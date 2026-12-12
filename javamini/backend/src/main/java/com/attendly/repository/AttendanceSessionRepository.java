package com.attendly.repository;

import com.attendly.domain.AttendanceSession;
import com.attendly.domain.SessionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AttendanceSessionRepository extends JpaRepository<AttendanceSession, UUID> {

    @EntityGraph(attributePaths = {"course", "course.instructor", "createdBy"})
    Optional<AttendanceSession> findWithDetailsById(UUID id);

    Optional<AttendanceSession> findByCourseIdAndStatus(UUID courseId, SessionStatus status);

    boolean existsByCourseIdAndStatus(UUID courseId, SessionStatus status);

    @EntityGraph(attributePaths = {"course", "createdBy"})
    Page<AttendanceSession> findAllByCourseIdOrderByStartedAtDesc(UUID courseId, Pageable pageable);

    @EntityGraph(attributePaths = {"course", "createdBy"})
    List<AttendanceSession> findAllByCourseIdInAndStatusOrderByStartedAtDesc(List<UUID> courseIds, SessionStatus status);
}
