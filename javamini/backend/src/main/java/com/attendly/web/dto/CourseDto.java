package com.attendly.web.dto;

import com.attendly.domain.Course;

import java.time.Instant;
import java.util.UUID;

public record CourseDto(
        UUID id,
        String code,
        String title,
        String term,
        UUID instructorId,
        String instructorName,
        String instructorEmail,
        boolean active,
        long enrolledCount,
        Instant createdAt,
        Instant updatedAt
) {
    public static CourseDto from(Course c, long enrolledCount) {
        return new CourseDto(
                c.getId(),
                c.getCode(),
                c.getTitle(),
                c.getTerm(),
                c.getInstructor().getId(),
                c.getInstructor().getFullName(),
                c.getInstructor().getEmail(),
                c.isActive(),
                enrolledCount,
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }
}
