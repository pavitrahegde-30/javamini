package com.attendly.repository;

import com.attendly.domain.Course;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CourseRepository extends JpaRepository<Course, UUID>, JpaSpecificationExecutor<Course> {

    @Override
    @EntityGraph(attributePaths = {"instructor"})
    Page<Course> findAll(Specification<Course> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"instructor"})
    Optional<Course> findWithInstructorById(UUID id);

    boolean existsByCode(String code);

    boolean existsByCodeAndIdNot(String code, UUID id);

    @EntityGraph(attributePaths = {"instructor"})
    List<Course> findAllByInstructorIdAndActiveTrueOrderByCodeAsc(UUID instructorId);

    @EntityGraph(attributePaths = {"instructor"})
    List<Course> findAllByInstructorIdOrderByCreatedAtDesc(UUID instructorId);
}
