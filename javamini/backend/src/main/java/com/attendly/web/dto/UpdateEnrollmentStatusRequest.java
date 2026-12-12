package com.attendly.web.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateEnrollmentStatusRequest(
        @NotNull(message = "Active status is required")
        Boolean active
) {
}
