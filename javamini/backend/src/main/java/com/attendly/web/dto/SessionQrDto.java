package com.attendly.web.dto;

import java.time.Instant;
import java.util.UUID;

public record SessionQrDto(
        UUID sessionId,
        UUID courseId,
        String courseCode,
        String courseTitle,
        String qrToken,
        Instant issuedAt,
        Instant expiresAt,
        long secondsRemaining,
        int rotationSeconds,
        int graceWindowSeconds,
        long checkedInCount,
        long enrolledCount
) {
}
