package com.attendly.service;

import com.attendly.domain.Course;
import com.attendly.domain.Enrollment;
import com.attendly.domain.User;
import com.attendly.domain.UserRole;
import com.attendly.exception.BadRequestException;
import com.attendly.exception.ConflictException;
import com.attendly.exception.ResourceNotFoundException;
import com.attendly.repository.EnrollmentRepository;
import com.attendly.security.AuthenticatedUser;
import com.attendly.web.dto.EnrollStudentRequest;
import com.attendly.web.dto.EnrollmentDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class EnrollmentService {

    private final EnrollmentRepository enrollmentRepository;
    private final CourseService courseService;
    private final UserService userService;
    private final AuditService auditService;
    private final Clock clock;

    public EnrollmentService(EnrollmentRepository enrollmentRepository,
                             CourseService courseService,
                             UserService userService,
                             AuditService auditService,
                             Clock clock) {
        this.enrollmentRepository = enrollmentRepository;
        this.courseService = courseService;
        this.userService = userService;
        this.auditService = auditService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<EnrollmentDto> listCourseEnrollments(UUID courseId, AuthenticatedUser currentUser) {
        Course course = courseService.requireCourseWithInstructor(courseId);
        courseService.verifyCourseReadAccess(course, currentUser);
        return enrollmentRepository.findAllByCourseIdOrderByStudentFullNameAsc(courseId)
                .stream()
                .map(EnrollmentDto::from)
                .toList();
    }

    @Transactional
    public EnrollmentDto enrollStudent(UUID courseId, EnrollStudentRequest request, UUID actorId) {
        User actor = userService.requireUser(actorId);
        Course course = courseService.requireCourseWithInstructor(courseId);
        if (!course.isActive()) {
            throw new BadRequestException("COURSE_INACTIVE", "Cannot enroll students into an inactive course.");
        }

        User student = userService.requireUser(request.studentId());
        if (student.getRole() != UserRole.STUDENT) {
            throw new BadRequestException("INVALID_STUDENT", "Only users with the STUDENT role can be enrolled.");
        }
        if (!student.isActive()) {
            throw new BadRequestException("STUDENT_INACTIVE", "Cannot enroll an inactive student.");
        }

        Instant now = Instant.now(clock);
        Optional<Enrollment> existingOpt = enrollmentRepository.findByCourseIdAndStudentId(courseId, student.getId());
        if (existingOpt.isPresent()) {
            Enrollment existing = existingOpt.get();
            if (existing.isActive()) {
                throw new ConflictException("ALREADY_ENROLLED", "Student is already actively enrolled in this course.");
            }
            existing.setActive(true);
            existing.setUpdatedAt(now);
            enrollmentRepository.save(existing);

            auditService.record(actor, "STUDENT_REENROLLED", "ENROLLMENT", existing.getId(), Map.of(
                    "courseId", course.getId().toString(),
                    "studentId", student.getId().toString()
            ));
            return EnrollmentDto.from(existing);
        }

        Enrollment enrollment = new Enrollment(UUID.randomUUID(), course, student, true, now);
        enrollmentRepository.save(enrollment);

        auditService.record(actor, "STUDENT_ENROLLED", "ENROLLMENT", enrollment.getId(), Map.of(
                "courseId", course.getId().toString(),
                "studentId", student.getId().toString()
        ));
        return EnrollmentDto.from(enrollment);
    }

    @Transactional
    public EnrollmentDto updateEnrollmentStatus(UUID enrollmentId, boolean active, UUID actorId) {
        User actor = userService.requireUser(actorId);
        Enrollment enrollment = enrollmentRepository.findWithDetailsById(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found."));

        if (active && !enrollment.getStudent().isActive()) {
            throw new BadRequestException("STUDENT_INACTIVE", "Cannot reactivate enrollment for an inactive student.");
        }

        enrollment.setActive(active);
        enrollment.setUpdatedAt(Instant.now(clock));
        enrollmentRepository.save(enrollment);

        auditService.record(actor, active ? "STUDENT_ENROLLED" : "STUDENT_DROPPED", "ENROLLMENT", enrollment.getId(), Map.of(
                "courseId", enrollment.getCourse().getId().toString(),
                "studentId", enrollment.getStudent().getId().toString(),
                "active", active
        ));
        return EnrollmentDto.from(enrollment);
    }
}
