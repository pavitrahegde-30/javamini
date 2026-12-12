package com.attendly.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "attendly")
public record AttendlyProperties(
        Jwt jwt,
        Cors cors,
        Attendance attendance,
        RateLimit rateLimit
) {
    public record Jwt(
            String secret,
            long accessTokenMinutes,
            long refreshTokenDays,
            boolean cookieSecure,
            String cookieSameSite
    ) {}

    public record Cors(
            List<String> allowedOrigins
    ) {}

    public record Attendance(
            int defaultLateAfterMinutes,
            int defaultQrRotationSeconds,
            int qrGraceWindowSeconds
    ) {}

    public record RateLimit(
            int authPerMinute,
            int setupPerMinute,
            int checkInPerMinute
    ) {}
}
