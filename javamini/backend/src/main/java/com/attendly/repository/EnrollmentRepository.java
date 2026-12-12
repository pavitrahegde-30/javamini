package com.attendly.repository;

import com.attendly.domain.Enrollment;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EnrollmentRepository extends JpaRepository<Enrollment, UUID> {

    @EntityGraph(attributePaths = {"course", "course.instructor", "student"})
    Optional<Enrollment> findWithDetailsById(UUID id);

    Optional<Enrollment> findByCourseIdAndStudentId(UUID courseId, UUID studentId);

    boolean existsByCourseIdAndStudentIdAndActiveTrue(UUID courseId, UUID studentId);

    @EntityGraph(attributePaths = {"student"})
    List<Enrollment> findAllByCourseIdOrderByStudentFullNameAsc(UUID courseId);

    @EntityGraph(attributePaths = {"student"})
    List<Enrollment> findAllByCourseIdAndActiveTrueOrderByStudentFullNameAsc(UUID courseId);

    @EntityGraph(attributePaths = {"course", "course.instructor"})
    List<Enrollment> findAllByStudentIdAndActiveTrueAndCourseActiveTrueOrderByCourseCodeAsc(UUID studentId);

    long countByCourseIdAndActiveTrue(UUID courseId);
}
