package com.attendly.web.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record StartSessionRequest(
        @Min(value = 0, message = "Late threshold must be at least 0 minutes")
        @Max(value = 1440, message = "Late threshold must be at most 1440 minutes")
        Integer lateAfterMinutes,

        @Min(value = 5, message = "QR rotation interval must be at least 5 seconds")
        @Max(value = 300, message = "QR rotation interval must be at most 300 seconds")
        Integer qrRotationSeconds
) {
}
