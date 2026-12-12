package com.attendly.web.dto;

import com.attendly.domain.Enrollment;

import java.time.Instant;
import java.util.UUID;

public record EnrollmentDto(
        UUID id,
        UUID courseId,
        UUID studentId,
        String studentName,
        String studentEmail,
        String studentOrStaffId,
        boolean active,
        Instant enrolledAt,
        Instant updatedAt
) {
    public static EnrollmentDto from(Enrollment e) {
        return new EnrollmentDto(
                e.getId(),
                e.getCourse().getId(),
                e.getStudent().getId(),
                e.getStudent().getFullName(),
                e.getStudent().getEmail(),
                e.getStudent().getStudentOrStaffId(),
                e.isActive(),
                e.getEnrolledAt(),
                e.getUpdatedAt()
        );
    }
}
