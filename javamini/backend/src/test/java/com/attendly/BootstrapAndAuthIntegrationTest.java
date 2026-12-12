package com.attendly;

import com.attendly.domain.UserRole;
import com.attendly.repository.*;
import com.attendly.web.CookieHelper;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class BootstrapAndAuthIntegrationTest extends PostgresTestBase {

    @Autowired private UserRepository userRepository;
    @Autowired private CourseRepository courseRepository;
    @Autowired private EnrollmentRepository enrollmentRepository;
    @Autowired private AttendanceSessionRepository sessionRepository;
    @Autowired private AttendanceRecordRepository recordRepository;
    @Autowired private AuditEventRepository auditEventRepository;

    @Test
    void bootsWithZeroBusinessRecordsAndLocksSetupAfterFirstAdmin() throws Exception {
        assertThat(userRepository.count()).isZero();
        assertThat(courseRepository.count()).isZero();
        assertThat(enrollmentRepository.count()).isZero();
        assertThat(sessionRepository.count()).isZero();
        assertThat(recordRepository.count()).isZero();
        assertThat(auditEventRepository.count()).isZero();

        mockMvc.perform(get("/api/v1/setup/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.initialized").value(false));

        // Validation failure returns fieldErrors cleanly
        mockMvc.perform(post("/api/v1/setup/admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "",
                                "email", "not-an-email",
                                "password", "short"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.fullName").exists())
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());

        // Create initial admin
        MvcResult setupRes = mockMvc.perform(post("/api/v1/setup/admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Ada Lovelace",
                                "email", "ADMIN@ATTENDLY.EDU",
                                "studentOrStaffId", "ADM-001",
                                "password", "StrongPass#2026"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value("admin@attendly.edu"))
                .andExpect(jsonPath("$.user.role").value("ADMIN"))
                .andReturn();

        Cookie refreshCookie = setupRes.getResponse().getCookie(CookieHelper.REFRESH_COOKIE_NAME);
        assertThat(refreshCookie).isNotNull();
        assertThat(refreshCookie.isHttpOnly()).isTrue();

        // Setup permanently locks
        mockMvc.perform(get("/api/v1/setup/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.initialized").value(true));

        mockMvc.perform(post("/api/v1/setup/admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Second Admin",
                                "email", "second@attendly.edu",
                                "password", "StrongPass#2026"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SETUP_LOCKED"));
    }

    @Test
    void supportsLoginRefreshLogoutAndBlocksDeactivatedUserImmediately() throws Exception {
        // Bootstrap admin
        MvcResult adminSetup = mockMvc.perform(post("/api/v1/setup/admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "System Admin",
                                "email", "admin@attendly.edu",
                                "password", "AdminPass#123"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();

        String adminToken = objectMapper.readTree(adminSetup.getResponse().getContentAsString())
                .get("accessToken").asText();

        // Admin creates student
        MvcResult studentCreated = mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Grace Hopper",
                                "email", "grace@attendly.edu",
                                "studentOrStaffId", "STU-100",
                                "role", UserRole.STUDENT.name(),
                                "password", "StudentPass#123"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String studentId = objectMapper.readTree(studentCreated.getResponse().getContentAsString())
                .get("id").asText();

        // Student logs in
        MvcResult loginRes = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "grace@attendly.edu",
                                "password", "StudentPass#123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        String studentAccessToken = objectMapper.readTree(loginRes.getResponse().getContentAsString())
                .get("accessToken").asText();
        Cookie studentRefreshCookie = loginRes.getResponse().getCookie(CookieHelper.REFRESH_COOKIE_NAME);
        assertThat(studentRefreshCookie).isNotNull();

        // Refresh rotates token
        MvcResult refreshRes = mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(studentRefreshCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();

        Cookie rotatedRefresh = refreshRes.getResponse().getCookie(CookieHelper.REFRESH_COOKIE_NAME);
        assertThat(rotatedRefresh).isNotNull();
        assertThat(rotatedRefresh.getValue()).isNotEqualTo(studentRefreshCookie.getValue());

        // Old refresh token is now revoked
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(studentRefreshCookie))
                .andExpect(status().isUnauthorized());

        // Admin deactivates Grace -> her valid unexpired JWT must be rejected immediately
        mockMvc.perform(put("/api/v1/users/" + studentId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Grace Hopper",
                                "email", "grace@attendly.edu",
                                "studentOrStaffId", "STU-100",
                                "role", "STUDENT",
                                "active", false
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + studentAccessToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ACCOUNT_INACTIVE"));

        // Logout revokes refresh token
        JsonNode adminJson = objectMapper.readTree(adminSetup.getResponse().getContentAsString());
        assertThat(adminJson.get("user").get("email").asText()).isEqualTo("admin@attendly.edu");
        Cookie adminRefresh = adminSetup.getResponse().getCookie(CookieHelper.REFRESH_COOKIE_NAME);
        mockMvc.perform(post("/api/v1/auth/logout").cookie(adminRefresh))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/auth/refresh").cookie(adminRefresh))
                .andExpect(status().isUnauthorized());
    }
}
