package com.attendly.service;

import com.attendly.domain.Course;
import com.attendly.domain.Enrollment;
import com.attendly.domain.User;
import com.attendly.domain.UserRole;
import com.attendly.exception.BadRequestException;
import com.attendly.exception.ConflictException;
import com.attendly.exception.ForbiddenException;
import com.attendly.exception.ResourceNotFoundException;
import com.attendly.repository.CourseRepository;
import com.attendly.repository.EnrollmentRepository;
import com.attendly.security.AuthenticatedUser;
import com.attendly.web.dto.CourseDto;
import com.attendly.web.dto.CreateCourseRequest;
import com.attendly.web.dto.PageResponse;
import com.attendly.web.dto.UpdateCourseRequest;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

@Service
public class CourseService {

    private final CourseRepository courseRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final UserService userService;
    private final AuditService auditService;
    private final Clock clock;

    public CourseService(CourseRepository courseRepository,
                         EnrollmentRepository enrollmentRepository,
                         UserService userService,
                         AuditService auditService,
                         Clock clock) {
        this.courseRepository = courseRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.userService = userService;
        this.auditService = auditService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<CourseDto> listCourses(AuthenticatedUser currentUser, String search, Boolean active, Pageable pageable) {
        if (currentUser.role() == UserRole.STUDENT) {
            List<CourseDto> enrolledCourses = enrollmentRepository
                    .findAllByStudentIdAndActiveTrueAndCourseActiveTrueOrderByCourseCodeAsc(currentUser.id())
                    .stream()
                    .map(Enrollment::getCourse)
                    .filter(c -> matchesSearch(c, search))
                    .map(c -> CourseDto.from(c, enrollmentRepository.countByCourseIdAndActiveTrue(c.getId())))
                    .toList();
            return paginateList(enrolledCourses, pageable);
        }

        Specification<Course> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (currentUser.role() == UserRole.INSTRUCTOR) {
                predicates.add(cb.equal(root.get("instructor").get("id"), currentUser.id()));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("code")), pattern),
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(root.get("term")), pattern)
                ));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<CourseDto> page = courseRepository.findAll(spec, pageable)
                .map(c -> CourseDto.from(c, enrollmentRepository.countByCourseIdAndActiveTrue(c.getId())));
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public CourseDto getCourse(UUID courseId, AuthenticatedUser currentUser) {
        Course course = requireCourseWithInstructor(courseId);
        verifyCourseReadAccess(course, currentUser);
        return CourseDto.from(course, enrollmentRepository.countByCourseIdAndActiveTrue(course.getId()));
    }

    @Transactional
    public CourseDto createCourse(CreateCourseRequest request, UUID actorId) {
        User actor = userService.requireUser(actorId);
        String code = request.code().trim().toUpperCase(Locale.ROOT);
        if (courseRepository.existsByCode(code)) {
            throw new ConflictException("COURSE_CODE_TAKEN", "A course with code '" + code + "' already exists.");
        }

        User instructor = validateActiveInstructor(request.instructorId());
        Instant now = Instant.now(clock);
        Course course = new Course(
                UUID.randomUUID(),
                code,
                request.title().trim(),
                request.term().trim(),
                instructor,
                true,
                now
        );
        courseRepository.save(course);

        auditService.record(actor, "COURSE_CREATED", "COURSE", course.getId(), Map.of(
                "code", course.getCode(),
                "instructorId", instructor.getId().toString()
        ));
        return CourseDto.from(course, 0L);
    }

    @Transactional
    public CourseDto updateCourse(UUID courseId, UpdateCourseRequest request, UUID actorId) {
        User actor = userService.requireUser(actorId);
        Course course = requireCourseWithInstructor(courseId);

        String code = request.code().trim().toUpperCase(Locale.ROOT);
        if (courseRepository.existsByCodeAndIdNot(code, courseId)) {
            throw new ConflictException("COURSE_CODE_TAKEN", "A course with code '" + code + "' already exists.");
        }

        User instructor = validateActiveInstructor(request.instructorId());
        course.setCode(code);
        course.setTitle(request.title().trim());
        course.setTerm(request.term().trim());
        course.setInstructor(instructor);
        course.setActive(Boolean.TRUE.equals(request.active()));
        course.setUpdatedAt(Instant.now(clock));
        courseRepository.save(course);

        auditService.record(actor, "COURSE_UPDATED", "COURSE", course.getId(), Map.of(
                "code", course.getCode(),
                "instructorId", instructor.getId().toString(),
                "active", course.isActive()
        ));
        return CourseDto.from(course, enrollmentRepository.countByCourseIdAndActiveTrue(course.getId()));
    }

    public Course requireCourseWithInstructor(UUID courseId) {
        return courseRepository.findWithInstructorById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found."));
    }

    public void verifyCourseReadAccess(Course course, AuthenticatedUser user) {
        if (user.role() == UserRole.ADMIN) {
            return;
        }
        if (user.role() == UserRole.INSTRUCTOR) {
            if (!course.getInstructor().getId().equals(user.id())) {
                throw new ForbiddenException("You do not have access to this course.");
            }
            return;
        }
        if (!course.isActive() || !enrollmentRepository.existsByCourseIdAndStudentIdAndActiveTrue(course.getId(), user.id())) {
            throw new ForbiddenException("You are not actively enrolled in this course.");
        }
    }

    public void verifyInstructorOwnership(Course course, AuthenticatedUser user) {
        if (user.role() != UserRole.INSTRUCTOR || !course.getInstructor().getId().equals(user.id())) {
            throw new ForbiddenException("Only the assigned instructor can manage this course's attendance.");
        }
    }

    private User validateActiveInstructor(UUID instructorId) {
        User instructor = userService.requireUser(instructorId);
        if (instructor.getRole() != UserRole.INSTRUCTOR) {
            throw new BadRequestException("INVALID_INSTRUCTOR", "Selected user must have the INSTRUCTOR role.");
        }
        if (!instructor.isActive()) {
            throw new BadRequestException("INSTRUCTOR_INACTIVE", "Selected instructor is inactive.");
        }
        return instructor;
    }

    private boolean matchesSearch(Course course, String search) {
        if (search == null || search.isBlank()) {
            return true;
        }
        String needle = search.trim().toLowerCase(Locale.ROOT);
        return course.getCode().toLowerCase(Locale.ROOT).contains(needle)
                || course.getTitle().toLowerCase(Locale.ROOT).contains(needle)
                || course.getTerm().toLowerCase(Locale.ROOT).contains(needle);
    }

    private PageResponse<CourseDto> paginateList(List<CourseDto> items, Pageable pageable) {
        int start = (int) pageable.getOffset();
        if (start >= items.size()) {
            return PageResponse.from(new PageImpl<>(List.of(), pageable, items.size()));
        }
        int end = Math.min(start + pageable.getPageSize(), items.size());
        return PageResponse.from(new PageImpl<>(items.subList(start, end), pageable, items.size()));
    }
}
