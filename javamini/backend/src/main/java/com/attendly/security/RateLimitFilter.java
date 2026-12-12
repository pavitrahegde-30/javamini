package com.attendly.security;

import com.attendly.exception.ApiError;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private final RateLimiterService rateLimiterService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public RateLimitFilter(RateLimiterService rateLimiterService, ObjectMapper objectMapper, Clock clock) {
        this.rateLimiterService = rateLimiterService;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();
        String clientIp = extractClientIp(request);

        boolean allowed = true;
        if (path.startsWith("/api/v1/auth/")) {
            allowed = rateLimiterService.tryConsumeAuth(clientIp);
        } else if (path.startsWith("/api/v1/setup/")) {
            allowed = rateLimiterService.tryConsumeSetup(clientIp);
        } else if (path.equals("/api/v1/attendance/check-in")) {
            allowed = rateLimiterService.tryConsumeCheckIn(clientIp);
        }

        if (!allowed) {
            ApiError error = new ApiError(
                    Instant.now(clock),
                    HttpStatus.TOO_MANY_REQUESTS.value(),
                    HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
                    "RATE_LIMITED",
                    "Too many requests. Please wait a moment and try again.",
                    path,
                    Map.of()
            );
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(response.getWriter(), error);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
