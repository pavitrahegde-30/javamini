package com.attendly.web.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record EnrollStudentRequest(
        @NotNull(message = "Student is required")
        UUID studentId
) {
}
