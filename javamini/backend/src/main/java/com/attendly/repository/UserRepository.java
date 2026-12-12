package com.attendly.repository;

import com.attendly.domain.User;
import com.attendly.domain.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID>, JpaSpecificationExecutor<User> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    boolean existsByEmailAndIdNot(String email, UUID id);

    @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END FROM User u WHERE u.studentOrStaffId = :studentOrStaffId")
    boolean existsByStudentOrStaffId(String studentOrStaffId);

    @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END FROM User u WHERE u.studentOrStaffId = :studentOrStaffId AND u.id <> :id")
    boolean existsByStudentOrStaffIdAndIdNot(String studentOrStaffId, UUID id);

    List<User> findAllByRoleAndActiveTrueOrderByFullNameAsc(UserRole role);

    @Query(value = "SELECT pg_advisory_xact_lock(:lockKey)", nativeQuery = true)
    void acquireAdvisoryLock(long lockKey);
}
