package com.attendly.web;

import com.attendly.config.AttendlyProperties;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

@Component
public class CookieHelper {

    public static final String REFRESH_COOKIE_NAME = "attendly_refresh";

    private final AttendlyProperties properties;

    public CookieHelper(AttendlyProperties properties) {
        this.properties = properties;
    }

    public ResponseCookie buildRefreshCookie(String rawRefreshToken) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, rawRefreshToken)
                .httpOnly(true)
                .secure(properties.jwt().cookieSecure())
                .sameSite(properties.jwt().cookieSameSite())
                .path("/api/v1/auth")
                .maxAge(Duration.ofDays(properties.jwt().refreshTokenDays()))
                .build();
    }

    public ResponseCookie clearRefreshCookie() {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(properties.jwt().cookieSecure())
                .sameSite(properties.jwt().cookieSameSite())
                .path("/api/v1/auth")
                .maxAge(Duration.ZERO)
                .build();
    }
}
