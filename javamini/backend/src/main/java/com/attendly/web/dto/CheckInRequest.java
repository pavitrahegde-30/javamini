package com.attendly.web.dto;

import com.attendly.domain.CheckInMethod;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CheckInRequest(
        @NotBlank(message = "Attendance code is required")
        @Size(max = 256, message = "Attendance code is invalid")
        String token,

        CheckInMethod method
) {
}
