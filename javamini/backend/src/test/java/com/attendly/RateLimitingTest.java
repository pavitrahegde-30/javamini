package com.attendly;

import com.attendly.config.AttendlyProperties;
import com.attendly.security.RateLimiterService;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitingTest {

    @Test
    void enforcesConfiguredPerMinuteLimits() {
        AttendlyProperties props = new AttendlyProperties(
                new AttendlyProperties.Jwt("secret", 15, 7, false, "Lax"),
                new AttendlyProperties.Cors(List.of("http://localhost:5173")),
                new AttendlyProperties.Attendance(10, 30, 10),
                new AttendlyProperties.RateLimit(3, 2, 4)
        );
        RateLimiterService service = new RateLimiterService(props);

        assertThat(service.tryConsumeAuth("10.0.0.1")).isTrue();
        assertThat(service.tryConsumeAuth("10.0.0.1")).isTrue();
        assertThat(service.tryConsumeAuth("10.0.0.1")).isTrue();
        assertThat(service.tryConsumeAuth("10.0.0.1")).isFalse();

        // Independent IP has its own bucket
        assertThat(service.tryConsumeAuth("10.0.0.2")).isTrue();

        assertThat(service.tryConsumeSetup("10.0.0.1")).isTrue();
        assertThat(service.tryConsumeSetup("10.0.0.1")).isTrue();
        assertThat(service.tryConsumeSetup("10.0.0.1")).isFalse();
    }
}
