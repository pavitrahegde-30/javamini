package com.attendly.repository;

import com.attendly.domain.AttendanceRecord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, UUID>, JpaSpecificationExecutor<AttendanceRecord> {

    @Override
    @EntityGraph(attributePaths = {"session", "session.course", "student", "recordedBy"})
    Page<AttendanceRecord> findAll(Specification<AttendanceRecord> spec, Pageable pageable);

    @Override
    @EntityGraph(attributePaths = {"session", "session.course", "student", "recordedBy"})
    List<AttendanceRecord> findAll(Specification<AttendanceRecord> spec, Sort sort);

    Optional<AttendanceRecord> findBySessionIdAndStudentId(UUID sessionId, UUID studentId);

    boolean existsBySessionIdAndStudentId(UUID sessionId, UUID studentId);

    @EntityGraph(attributePaths = {"session", "session.course", "student", "recordedBy"})
    List<AttendanceRecord> findAllBySessionIdOrderByStudentFullNameAsc(UUID sessionId);

    long countBySessionId(UUID sessionId);
}
