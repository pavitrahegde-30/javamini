package com.attendly.service;

import com.attendly.config.AttendlyProperties;
import com.attendly.domain.*;
import com.attendly.exception.*;
import com.attendly.repository.AttendanceRecordRepository;
import com.attendly.repository.EnrollmentRepository;
import com.attendly.repository.QrTokenRepository;
import com.attendly.security.AuthenticatedUser;
import com.attendly.security.TokenHashService;
import com.attendly.web.dto.*;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AttendanceService {

    private final AttendanceRecordRepository attendanceRecordRepository;
    private final QrTokenRepository qrTokenRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final SessionService sessionService;
    private final CourseService courseService;
    private final UserService userService;
    private final TokenHashService tokenHashService;
    private final AuditService auditService;
    private final AttendlyProperties properties;
    private final Clock clock;

    public AttendanceService(AttendanceRecordRepository attendanceRecordRepository,
                             QrTokenRepository qrTokenRepository,
                             EnrollmentRepository enrollmentRepository,
                             SessionService sessionService,
                             CourseService courseService,
                             UserService userService,
                             TokenHashService tokenHashService,
                             AuditService auditService,
                             AttendlyProperties properties,
                             Clock clock) {
        this.attendanceRecordRepository = attendanceRecordRepository;
        this.qrTokenRepository = qrTokenRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.sessionService = sessionService;
        this.courseService = courseService;
        this.userService = userService;
        this.tokenHashService = tokenHashService;
        this.auditService = auditService;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional
    public AttendanceRecordDto checkIn(CheckInRequest request, AuthenticatedUser currentUser) {
        // 1. Authenticated active student
        User student = userService.requireUser(currentUser.id());
        if (student.getRole() != UserRole.STUDENT || !student.isActive()) {
            throw new ForbiddenException("STUDENT_ONLY", "Only active students can submit attendance check-ins.");
        }

        CheckInMethod method = request.method() != null ? request.method() : CheckInMethod.MANUAL_CODE;
        if (method == CheckInMethod.INSTRUCTOR_MANUAL) {
            throw new BadRequestException("INVALID_METHOD", "Invalid check-in method for student submission.");
        }

        String rawToken = request.token() != null ? request.token().trim() : "";
        if (rawToken.isEmpty()) {
            throw new BadRequestException("INVALID_CODE", "Invalid attendance code.");
        }

        // 2. Valid non-expired / grace-window token
        String tokenHash = tokenHashService.sha256Hex(rawToken);
        QrToken qrToken = qrTokenRepository.findWithSessionByTokenHash(tokenHash)
                .orElseThrow(() -> new BadRequestException("INVALID_CODE", "Invalid attendance code. Please check the code and try again."));

        AttendanceSession session = qrToken.getSession();
        Instant now = Instant.now(clock);

        // 3. Session is OPEN (check closed session explicitly for clear user message)
        if (session.getStatus() != SessionStatus.OPEN) {
            throw new ConflictException("SESSION_CLOSED", "This attendance session is closed.");
        }

        Instant graceDeadline = qrToken.getExpiresAt().plusSeconds(properties.attendance().qrGraceWindowSeconds());
        if (qrToken.isRevoked() || now.isAfter(graceDeadline)) {
            throw new GoneException("EXPIRED_CODE", "This QR code has expired. Please scan the latest code displayed by your instructor.");
        }

        // 4. Student has active enrollment in that course
        Course course = session.getCourse();
        if (!course.isActive() || !enrollmentRepository.existsByCourseIdAndStudentIdAndActiveTrue(course.getId(), student.getId())) {
            throw new ForbiddenException("NOT_ENROLLED", "You are not actively enrolled in this course.");
        }

        // 5. No existing record for (session_id, student_id)
        if (attendanceRecordRepository.existsBySessionIdAndStudentId(session.getId(), student.getId())) {
            throw new ConflictException("ALREADY_CHECKED_IN", "You have already checked in for this session.");
        }

        Instant lateCutoff = session.getStartedAt().plusSeconds(session.getLateAfterMinutes() * 60L);
        AttendanceStatus status = now.isAfter(lateCutoff) ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;

        AttendanceRecord record = new AttendanceRecord(
                UUID.randomUUID(),
                session,
                student,
                status,
                method,
                now,
                student,
                null,
                now
        );
        attendanceRecordRepository.save(record);

        auditService.record(student, "ATTENDANCE_RECORDED", "ATTENDANCE_RECORD", record.getId(), Map.of(
                "sessionId", session.getId().toString(),
                "courseId", course.getId().toString(),
                "status", status.name(),
                "method", method.name()
        ));

        return AttendanceRecordDto.from(record);
    }

    @Transactional
    public AttendanceRecordDto manualOverride(UUID sessionId, ManualAttendanceRequest request, AuthenticatedUser actor) {
        AttendanceSession session = sessionService.requireSessionWithDetails(sessionId);
        courseService.verifyInstructorOwnership(session.getCourse(), actor);

        User instructor = userService.requireUser(actor.id());
        User student = userService.requireUser(request.studentId());
        if (student.getRole() != UserRole.STUDENT) {
            throw new BadRequestException("INVALID_STUDENT", "Attendance can only be recorded for a student.");
        }

        boolean isEnrolled = enrollmentRepository.existsByCourseIdAndStudentIdAndActiveTrue(
                session.getCourse().getId(), student.getId());
        Optional<AttendanceRecord> existingOpt = attendanceRecordRepository
                .findBySessionIdAndStudentId(sessionId, student.getId());

        if (!isEnrolled && existingOpt.isEmpty()) {
            throw new BadRequestException("NOT_ENROLLED", "Student is not actively enrolled in this course.");
        }

        Instant now = Instant.now(clock);
        String cleanNote = normalizeNote(request.note());

        if (existingOpt.isPresent()) {
            AttendanceRecord existing = existingOpt.get();
            AttendanceStatus oldStatus = existing.getStatus();
            existing.setStatus(request.status());
            existing.setCheckInMethod(CheckInMethod.INSTRUCTOR_MANUAL);
            existing.setRecordedBy(instructor);
            existing.setNote(cleanNote);
            existing.setUpdatedAt(now);
            attendanceRecordRepository.save(existing);

            auditService.record(instructor, "ATTENDANCE_UPDATED", "ATTENDANCE_RECORD", existing.getId(), Map.of(
                    "sessionId", sessionId.toString(),
                    "studentId", student.getId().toString(),
                    "oldStatus", oldStatus.name(),
                    "newStatus", request.status().name(),
                    "note", cleanNote != null ? cleanNote : ""
            ));
            return AttendanceRecordDto.from(existing);
        }

        AttendanceRecord created = new AttendanceRecord(
                UUID.randomUUID(),
                session,
                student,
                request.status(),
                CheckInMethod.INSTRUCTOR_MANUAL,
                now,
                instructor,
                cleanNote,
                now
        );
        attendanceRecordRepository.save(created);

        auditService.record(instructor, "ATTENDANCE_RECORDED", "ATTENDANCE_RECORD", created.getId(), Map.of(
                "sessionId", sessionId.toString(),
                "studentId", student.getId().toString(),
                "status", request.status().name(),
                "method", CheckInMethod.INSTRUCTOR_MANUAL.name(),
                "note", cleanNote != null ? cleanNote : ""
        ));
        return AttendanceRecordDto.from(created);
    }

    @Transactional(readOnly = true)
    public List<SessionRosterEntryDto> getSessionRoster(UUID sessionId, AuthenticatedUser actor) {
        AttendanceSession session = sessionService.requireSessionWithDetails(sessionId);
        if (actor.role() == UserRole.STUDENT) {
            throw new ForbiddenException("Students cannot view the full session roster.");
        }
        courseService.verifyCourseReadAccess(session.getCourse(), actor);

        List<Enrollment> activeEnrollments = enrollmentRepository
                .findAllByCourseIdAndActiveTrueOrderByStudentFullNameAsc(session.getCourse().getId());
        List<AttendanceRecord> records = attendanceRecordRepository.findAllBySessionIdOrderByStudentFullNameAsc(sessionId);

        Map<UUID, AttendanceRecord> byStudentId = records.stream()
                .collect(Collectors.toMap(r -> r.getStudent().getId(), r -> r));

        List<SessionRosterEntryDto> roster = new ArrayList<>();
        Set<UUID> includedStudents = new HashSet<>();

        for (Enrollment enrollment : activeEnrollments) {
            User student = enrollment.getStudent();
            includedStudents.add(student.getId());
            AttendanceRecord r = byStudentId.get(student.getId());
            roster.add(new SessionRosterEntryDto(
                    student.getId(),
                    student.getFullName(),
                    student.getEmail(),
                    student.getStudentOrStaffId(),
                    r != null ? r.getId() : null,
                    r != null ? r.getStatus() : null,
                    r != null ? r.getCheckInMethod() : null,
                    r != null ? r.getCheckedInAt() : null,
                    r != null ? r.getNote() : null
            ));
        }

        for (AttendanceRecord r : records) {
            User student = r.getStudent();
            if (!includedStudents.contains(student.getId())) {
                roster.add(new SessionRosterEntryDto(
                        student.getId(),
                        student.getFullName(),
                        student.getEmail(),
                        student.getStudentOrStaffId(),
                        r.getId(),
                        r.getStatus(),
                        r.getCheckInMethod(),
                        r.getCheckedInAt(),
                        r.getNote()
                ));
            }
        }

        roster.sort(Comparator.comparing(SessionRosterEntryDto::studentName, String.CASE_INSENSITIVE_ORDER));
        return roster;
    }

    @Transactional(readOnly = true)
    public PageResponse<AttendanceRecordDto> queryAttendance(AuthenticatedUser currentUser,
                                                             UUID courseId,
                                                             UUID sessionId,
                                                             AttendanceStatus status,
                                                             Instant from,
                                                             Instant to,
                                                             String search,
                                                             Pageable pageable) {
        Specification<AttendanceRecord> spec = buildSpec(currentUser, courseId, sessionId, status, from, to, search);
        return PageResponse.from(attendanceRecordRepository.findAll(spec, pageable).map(AttendanceRecordDto::from));
    }

    @Transactional(readOnly = true)
    public CsvExportResult exportCourseCsv(UUID courseId,
                                           AttendanceStatus status,
                                           Instant from,
                                           Instant to,
                                           String search,
                                           AuthenticatedUser currentUser) {
        Course course = courseService.requireCourseWithInstructor(courseId);
        if (currentUser.role() == UserRole.STUDENT) {
            throw new ForbiddenException("Students cannot export course attendance CSV.");
        }
        courseService.verifyCourseReadAccess(course, currentUser);

        Specification<AttendanceRecord> spec = buildSpec(currentUser, courseId, null, status, from, to, search);
        Sort sort = Sort.by(Sort.Order.desc("checkedInAt"), Sort.Order.asc("student.fullName"));
        List<AttendanceRecord> records = attendanceRecordRepository.findAll(spec, sort);

        StringBuilder sb = new StringBuilder();
        sb.append("Course Code,Course Title,Session Started At (UTC),Student Name,Student Email,Student ID,Status,Check-In Method,Checked In At (UTC),Recorded By,Note\r\n");

        for (AttendanceRecord r : records) {
            sb.append(csvCell(r.getSession().getCourse().getCode())).append(',')
              .append(csvCell(r.getSession().getCourse().getTitle())).append(',')
              .append(csvCell(DateTimeFormatter.ISO_INSTANT.format(r.getSession().getStartedAt()))).append(',')
              .append(csvCell(r.getStudent().getFullName())).append(',')
              .append(csvCell(r.getStudent().getEmail())).append(',')
              .append(csvCell(r.getStudent().getStudentOrStaffId())).append(',')
              .append(csvCell(r.getStatus().name())).append(',')
              .append(csvCell(r.getCheckInMethod().name())).append(',')
              .append(csvCell(DateTimeFormatter.ISO_INSTANT.format(r.getCheckedInAt()))).append(',')
              .append(csvCell(r.getRecordedBy().getFullName())).append(',')
              .append(csvCell(r.getNote())).append("\r\n");
        }

        String safeCode = course.getCode().replaceAll("[^A-Za-z0-9_-]", "_");
        return new CsvExportResult(safeCode + "-attendance.csv", sb.toString());
    }

    private Specification<AttendanceRecord> buildSpec(AuthenticatedUser currentUser,
                                                      UUID courseId,
                                                      UUID sessionId,
                                                      AttendanceStatus status,
                                                      Instant from,
                                                      Instant to,
                                                      String search) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            Join<AttendanceRecord, AttendanceSession> sessionJoin = root.join("session");
            Join<AttendanceSession, Course> courseJoin = sessionJoin.join("course");
            Join<AttendanceRecord, User> studentJoin = root.join("student");

            if (currentUser.role() == UserRole.STUDENT) {
                predicates.add(cb.equal(studentJoin.get("id"), currentUser.id()));
            } else if (currentUser.role() == UserRole.INSTRUCTOR) {
                predicates.add(cb.equal(courseJoin.get("instructor").get("id"), currentUser.id()));
            }

            if (courseId != null) {
                predicates.add(cb.equal(courseJoin.get("id"), courseId));
            }
            if (sessionId != null) {
                predicates.add(cb.equal(sessionJoin.get("id"), sessionId));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("checkedInAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("checkedInAt"), to));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(studentJoin.get("fullName")), pattern),
                        cb.like(cb.lower(studentJoin.get("email")), pattern),
                        cb.like(cb.lower(cb.coalesce(studentJoin.get("studentOrStaffId"), "")), pattern),
                        cb.like(cb.lower(courseJoin.get("code")), pattern)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private String normalizeNote(String note) {
        if (note == null) {
            return null;
        }
        String trimmed = note.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /**
     * Escapes a CSV cell according to RFC 4180 and mitigates CSV formula injection
     * by prefixing values starting with =, +, -, @, tab, or CR with a single quote.
     */
    static String csvCell(String raw) {
        if (raw == null) {
            return "";
        }
        String sanitized = raw;
        if (!sanitized.isEmpty()) {
            char first = sanitized.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                sanitized = "'" + sanitized;
            }
        }
        boolean needsQuotes = sanitized.contains(",") || sanitized.contains("\"")
                || sanitized.contains("\n") || sanitized.contains("\r");
        if (needsQuotes) {
            return "\"" + sanitized.replace("\"", "\"\"") + "\"";
        }
        return sanitized;
    }

    public record CsvExportResult(String filename, String content) {
    }
}
