package com.attendly.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record UpdateCourseRequest(
        @NotBlank(message = "Course code is required")
        @Size(min = 2, max = 32, message = "Course code must be between 2 and 32 characters")
        String code,

        @NotBlank(message = "Course title is required")
        @Size(min = 2, max = 200, message = "Course title must be between 2 and 200 characters")
        String title,

        @NotBlank(message = "Academic term is required")
        @Size(min = 2, max = 64, message = "Term must be between 2 and 64 characters")
        String term,

        @NotNull(message = "Instructor is required")
        UUID instructorId,

        @NotNull(message = "Active status is required")
        Boolean active
) {
}
