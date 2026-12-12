package com.attendly.service;

import com.attendly.config.AttendlyProperties;
import com.attendly.domain.*;
import com.attendly.exception.BadRequestException;
import com.attendly.exception.ConflictException;
import com.attendly.exception.ResourceNotFoundException;
import com.attendly.repository.AttendanceRecordRepository;
import com.attendly.repository.AttendanceSessionRepository;
import com.attendly.repository.EnrollmentRepository;
import com.attendly.repository.QrTokenRepository;
import com.attendly.security.AuthenticatedUser;
import com.attendly.security.TokenHashService;
import com.attendly.web.dto.*;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class SessionService {

    private final AttendanceSessionRepository sessionRepository;
    private final QrTokenRepository qrTokenRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final CourseService courseService;
    private final UserService userService;
    private final TokenHashService tokenHashService;
    private final AuditService auditService;
    private final AttendlyProperties properties;
    private final Clock clock;

    private final Map<UUID, ActiveQrState> activeQrTokens = new ConcurrentHashMap<>();
    private final Map<UUID, Object> sessionLocks = new ConcurrentHashMap<>();

    public SessionService(AttendanceSessionRepository sessionRepository,
                          QrTokenRepository qrTokenRepository,
                          AttendanceRecordRepository attendanceRecordRepository,
                          EnrollmentRepository enrollmentRepository,
                          CourseService courseService,
                          UserService userService,
                          TokenHashService tokenHashService,
                          AuditService auditService,
                          AttendlyProperties properties,
                          Clock clock) {
        this.sessionRepository = sessionRepository;
        this.qrTokenRepository = qrTokenRepository;
        this.attendanceRecordRepository = attendanceRecordRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.courseService = courseService;
        this.userService = userService;
        this.tokenHashService = tokenHashService;
        this.auditService = auditService;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional
    public SessionDto startSession(UUID courseId, StartSessionRequest request, AuthenticatedUser actor) {
        Course course = courseService.requireCourseWithInstructor(courseId);
        courseService.verifyInstructorOwnership(course, actor);

        if (!course.isActive()) {
            throw new BadRequestException("COURSE_INACTIVE", "Cannot start a session for an inactive course.");
        }

        if (sessionRepository.existsByCourseIdAndStatus(courseId, SessionStatus.OPEN)) {
            throw new ConflictException("SESSION_ALREADY_OPEN", "An attendance session is already open for this course.");
        }

        int lateAfter = request != null && request.lateAfterMinutes() != null
                ? request.lateAfterMinutes()
                : properties.attendance().defaultLateAfterMinutes();
        int rotationSeconds = request != null && request.qrRotationSeconds() != null
                ? request.qrRotationSeconds()
                : properties.attendance().defaultQrRotationSeconds();

        User instructor = userService.requireUser(actor.id());
        Instant now = Instant.now(clock);

        AttendanceSession session = new AttendanceSession(
                UUID.randomUUID(),
                course,
                instructor,
                now,
                lateAfter,
                rotationSeconds,
                now
        );
        sessionRepository.save(session);

        issueAndCacheQrToken(session, now);

        auditService.record(instructor, "SESSION_STARTED", "SESSION", session.getId(), Map.of(
                "courseId", course.getId().toString(),
                "courseCode", course.getCode(),
                "lateAfterMinutes", lateAfter,
                "qrRotationSeconds", rotationSeconds
        ));

        long enrolledCount = enrollmentRepository.countByCourseIdAndActiveTrue(courseId);
        return SessionDto.from(session, 0L, enrolledCount);
    }

    @Transactional
    public SessionQrDto getCurrentQr(UUID sessionId, AuthenticatedUser actor) {
        Object lock = sessionLocks.computeIfAbsent(sessionId, id -> new Object());
        synchronized (lock) {
            AttendanceSession session = requireSessionWithDetails(sessionId);
            courseService.verifyInstructorOwnership(session.getCourse(), actor);

            if (session.getStatus() != SessionStatus.OPEN) {
                throw new ConflictException("SESSION_CLOSED", "This attendance session is already closed.");
            }

            Instant now = Instant.now(clock);
            ActiveQrState state = activeQrTokens.get(sessionId);
            if (state == null || !now.isBefore(state.expiresAt())) {
                state = issueAndCacheQrToken(session, now);
            }

            long secondsRemaining = Math.max(0L, Duration.between(now, state.expiresAt()).getSeconds());
            long checkedInCount = attendanceRecordRepository.countBySessionId(sessionId);
            long enrolledCount = enrollmentRepository.countByCourseIdAndActiveTrue(session.getCourse().getId());

            return new SessionQrDto(
                    session.getId(),
                    session.getCourse().getId(),
                    session.getCourse().getCode(),
                    session.getCourse().getTitle(),
                    state.rawToken(),
                    state.issuedAt(),
                    state.expiresAt(),
                    secondsRemaining,
                    session.getQrRotationSeconds(),
                    properties.attendance().qrGraceWindowSeconds(),
                    checkedInCount,
                    enrolledCount
            );
        }
    }

    @Transactional
    public SessionDto closeSession(UUID sessionId, CloseSessionRequest request, AuthenticatedUser actor) {
        AttendanceSession session = requireSessionWithDetails(sessionId);
        courseService.verifyInstructorOwnership(session.getCourse(), actor);

        if (session.getStatus() == SessionStatus.CLOSED) {
            throw new ConflictException("SESSION_ALREADY_CLOSED", "This session is already closed.");
        }

        Instant now = Instant.now(clock);
        session.setStatus(SessionStatus.CLOSED);
        session.setEndedAt(now);
        session.setUpdatedAt(now);
        sessionRepository.save(session);

        qrTokenRepository.revokeAllBySessionId(sessionId);
        activeQrTokens.remove(sessionId);
        sessionLocks.remove(sessionId);

        User instructor = userService.requireUser(actor.id());
        boolean markAbsent = request == null || !Boolean.FALSE.equals(request.markRemainingAbsent());
        int autoAbsentCount = 0;

        if (markAbsent) {
            List<Enrollment> activeEnrollments = enrollmentRepository
                    .findAllByCourseIdAndActiveTrueOrderByStudentFullNameAsc(session.getCourse().getId());
            for (Enrollment enrollment : activeEnrollments) {
                UUID studentId = enrollment.getStudent().getId();
                if (!attendanceRecordRepository.existsBySessionIdAndStudentId(sessionId, studentId)) {
                    AttendanceRecord absentRecord = new AttendanceRecord(
                            UUID.randomUUID(),
                            session,
                            enrollment.getStudent(),
                            AttendanceStatus.ABSENT,
                            CheckInMethod.INSTRUCTOR_MANUAL,
                            now,
                            instructor,
                            "Automatically marked absent when session closed",
                            now
                    );
                    attendanceRecordRepository.save(absentRecord);
                    auditService.record(instructor, "ATTENDANCE_RECORDED", "ATTENDANCE_RECORD", absentRecord.getId(), Map.of(
                            "sessionId", sessionId.toString(),
                            "studentId", studentId.toString(),
                            "status", AttendanceStatus.ABSENT.name(),
                            "reason", "SESSION_CLOSED_AUTO_ABSENT"
                    ));
                    autoAbsentCount++;
                }
            }
        }

        auditService.record(instructor, "SESSION_ENDED", "SESSION", session.getId(), Map.of(
                "courseId", session.getCourse().getId().toString(),
                "autoMarkedAbsentCount", autoAbsentCount
        ));

        long checkedInCount = attendanceRecordRepository.countBySessionId(sessionId);
        long enrolledCount = enrollmentRepository.countByCourseIdAndActiveTrue(session.getCourse().getId());
        return SessionDto.from(session, checkedInCount, enrolledCount);
    }

    @Transactional(readOnly = true)
    public PageResponse<SessionDto> listCourseSessions(UUID courseId, AuthenticatedUser actor, Pageable pageable) {
        Course course = courseService.requireCourseWithInstructor(courseId);
        courseService.verifyCourseReadAccess(course, actor);

        long enrolledCount = enrollmentRepository.countByCourseIdAndActiveTrue(courseId);
        return PageResponse.from(sessionRepository.findAllByCourseIdOrderByStartedAtDesc(courseId, pageable)
                .map(s -> SessionDto.from(s, attendanceRecordRepository.countBySessionId(s.getId()), enrolledCount)));
    }

    @Transactional(readOnly = true)
    public SessionDto getSession(UUID sessionId, AuthenticatedUser actor) {
        AttendanceSession session = requireSessionWithDetails(sessionId);
        courseService.verifyCourseReadAccess(session.getCourse(), actor);
        long checkedInCount = attendanceRecordRepository.countBySessionId(sessionId);
        long enrolledCount = enrollmentRepository.countByCourseIdAndActiveTrue(session.getCourse().getId());
        return SessionDto.from(session, checkedInCount, enrolledCount);
    }

    @Transactional(readOnly = true)
    public List<SessionDto> listOpenSessionsForUser(AuthenticatedUser actor) {
        List<UUID> courseIds;
        if (actor.role() == UserRole.STUDENT) {
            courseIds = enrollmentRepository
                    .findAllByStudentIdAndActiveTrueAndCourseActiveTrueOrderByCourseCodeAsc(actor.id())
                    .stream()
                    .map(e -> e.getCourse().getId())
                    .toList();
        } else if (actor.role() == UserRole.INSTRUCTOR) {
            courseIds = courseService.listCourses(actor, null, true, Pageable.unpaged())
                    .content()
                    .stream()
                    .map(CourseDto::id)
                    .toList();
        } else {
            courseIds = courseService.listCourses(actor, null, true, Pageable.unpaged())
                    .content()
                    .stream()
                    .map(CourseDto::id)
                    .toList();
        }

        if (courseIds.isEmpty()) {
            return List.of();
        }
        return sessionRepository.findAllByCourseIdInAndStatusOrderByStartedAtDesc(courseIds, SessionStatus.OPEN)
                .stream()
                .map(s -> SessionDto.from(
                        s,
                        attendanceRecordRepository.countBySessionId(s.getId()),
                        enrollmentRepository.countByCourseIdAndActiveTrue(s.getCourse().getId())
                ))
                .toList();
    }

    public AttendanceSession requireSessionWithDetails(UUID sessionId) {
        return sessionRepository.findWithDetailsById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Attendance session not found."));
    }

    private ActiveQrState issueAndCacheQrToken(AttendanceSession session, Instant now) {
        String rawToken = tokenHashService.generateOpaqueToken();
        String tokenHash = tokenHashService.sha256Hex(rawToken);
        Instant expiresAt = now.plusSeconds(session.getQrRotationSeconds());

        QrToken qrToken = new QrToken(UUID.randomUUID(), session, tokenHash, now, expiresAt);
        qrTokenRepository.save(qrToken);

        ActiveQrState state = new ActiveQrState(rawToken, now, expiresAt);
        activeQrTokens.put(session.getId(), state);
        return state;
    }

    private record ActiveQrState(String rawToken, Instant issuedAt, Instant expiresAt) {
    }
}
