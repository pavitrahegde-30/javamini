package com.attendly;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.io.IOException;
import java.time.Instant;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestClockConfig.class)
public abstract class PostgresTestBase {

    private static final EmbeddedPostgres POSTGRES = startPostgres();

    private static EmbeddedPostgres startPostgres() {
        try {
            return EmbeddedPostgres.builder().start();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to start embedded PostgreSQL 16 for tests", e);
        }
    }

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "postgres");
        registry.add("attendly.jwt.secret", () -> "test-secret-key-must-be-at-least-32-bytes-long-12345");
        registry.add("attendly.rate-limit.auth-per-minute", () -> "1000");
        registry.add("attendly.rate-limit.setup-per-minute", () -> "1000");
        registry.add("attendly.rate-limit.check-in-per-minute", () -> "1000");
    }

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected JdbcTemplate jdbcTemplate;

    @Autowired
    protected TestClockConfig.MutableClock clock;

    @BeforeEach
    void resetState() {
        clock.setInstant(Instant.parse("2026-12-12T10:00:00Z"));
        jdbcTemplate.execute(
                "TRUNCATE TABLE qr_tokens, attendance_records, attendance_sessions, enrollments, courses, refresh_tokens, users CASCADE"
        );
        // audit_events has an immutability trigger for normal UPDATE/DELETE, while TRUNCATE resets clean test state
        jdbcTemplate.execute("TRUNCATE TABLE audit_events CASCADE");
    }
}
