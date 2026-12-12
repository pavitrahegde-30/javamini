package com.attendly;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AttendanceWorkflowIntegrationTest extends PostgresTestBase {

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    @Test
    void fullQrAttendanceLifecycleGraceWindowOverrideAuditAndCsvExport() throws Exception {
        // 1. Bootstrap admin
        MvcResult adminSetup = mockMvc.perform(post("/api/v1/setup/admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Admin",
                                "email", "admin@attendly.edu",
                                "password", "AdminPass#123"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String adminToken = objectMapper.readTree(adminSetup.getResponse().getContentAsString()).get("accessToken").asText();

        // 2. Create instructor & 4 students (including formula-injection name for CSV safety check)
        String instId = createUser(adminToken, "Dr. Alan Turing", "turing@attendly.edu", "INST-1", "INSTRUCTOR");
        String stu1Id = createUser(adminToken, "Alice Smith", "alice@attendly.edu", "S-1", "STUDENT");
        String stu2Id = createUser(adminToken, "=CMD|'/C calc'!A0", "bob@attendly.edu", "S-2", "STUDENT");
        String stu3Id = createUser(adminToken, "Charlie Absent", "charlie@attendly.edu", "S-3", "STUDENT");
        String stu5Id = createUser(adminToken, "Diana Late", "diana@attendly.edu", "S-5", "STUDENT");
        createUser(adminToken, "Unenrolled Eve", "eve@attendly.edu", "S-4", "STUDENT");

        String instToken = login("turing@attendly.edu", "Pass#12345");
        String aliceToken = login("alice@attendly.edu", "Pass#12345");
        String bobToken = login("bob@attendly.edu", "Pass#12345");
        String dianaToken = login("diana@attendly.edu", "Pass#12345");
        String eveToken = login("eve@attendly.edu", "Pass#12345");

        // 3. Create course & enroll Alice, Bob, Charlie, Diana (not Eve)
        MvcResult courseRes = mockMvc.perform(post("/api/v1/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "CS201",
                                "title", "Algorithms",
                                "term", "Spring 2026",
                                "instructorId", instId
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String courseId = objectMapper.readTree(courseRes.getResponse().getContentAsString()).get("id").asText();

        for (String sid : new String[]{stu1Id, stu2Id, stu3Id, stu5Id}) {
            mockMvc.perform(post("/api/v1/courses/" + courseId + "/enrollments")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("studentId", sid))))
                    .andExpect(status().isCreated());
        }

        // 4. Instructor starts session (lateAfterMinutes=5, qrRotationSeconds=20)
        MvcResult sessionRes = mockMvc.perform(post("/api/v1/courses/" + courseId + "/sessions")
                        .header("Authorization", "Bearer " + instToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "lateAfterMinutes", 5,
                                "qrRotationSeconds", 20
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String sessionId = objectMapper.readTree(sessionRes.getResponse().getContentAsString()).get("id").asText();

        // Partial unique index prevents a second OPEN session on the same course
        mockMvc.perform(post("/api/v1/courses/" + courseId + "/sessions")
                        .header("Authorization", "Bearer " + instToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SESSION_ALREADY_OPEN"));

        // Fetch initial QR token T1 (expires at +20s, grace window +10s => valid until +30s)
        MvcResult qr1Res = mockMvc.perform(get("/api/v1/sessions/" + sessionId + "/qr")
                        .header("Authorization", "Bearer " + instToken))
                .andExpect(status().isOk())
                .andReturn();
        String token1 = objectMapper.readTree(qr1Res.getResponse().getContentAsString()).get("qrToken").asText();

        // Invalid token rejected
        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", "totally-fake-token",
                                "method", "QR"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CODE"));

        // Unenrolled Eve rejected
        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + eveToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", token1,
                                "method", "QR"
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOT_ENROLLED"));

        // Alice checks in at +10s -> PRESENT
        clock.advanceSeconds(10);
        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", token1,
                                "method", "QR"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PRESENT"))
                .andExpect(jsonPath("$.checkInMethod").value("QR"));

        // Duplicate check-in by Alice -> 409 Conflict
        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", token1,
                                "method", "QR"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_CHECKED_IN"));

        // Advance past nominal rotation (+20s) by +15s total (+25s from start, inside 10s grace window of T1!)
        clock.advanceSeconds(15);
        // Trigger rotation so T2 is issued while T1 is in grace window
        MvcResult qr2Res = mockMvc.perform(get("/api/v1/sessions/" + sessionId + "/qr")
                        .header("Authorization", "Bearer " + instToken))
                .andExpect(status().isOk())
                .andReturn();
        String token2 = objectMapper.readTree(qr2Res.getResponse().getContentAsString()).get("qrToken").asText();
        assertThat(token2).isNotEqualTo(token1);

        // Bob checks in using T1 during grace window -> accepted!
        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", token1,
                                "method", "MANUAL_CODE"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PRESENT"))
                .andExpect(jsonPath("$.checkInMethod").value("MANUAL_CODE"));

        // Advance past T1 grace window and past lateAfterMinutes (5 min = 300s)
        clock.advanceSeconds(350);
        // Old T1 is now expired -> 410 Gone
        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + eveToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", token1,
                                "method", "QR"
                        ))))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("EXPIRED_CODE"));

        // Fetch fresh rotated QR T3 after late cutoff -> Diana checks in as LATE
        MvcResult qr3Res = mockMvc.perform(get("/api/v1/sessions/" + sessionId + "/qr")
                        .header("Authorization", "Bearer " + instToken))
                .andExpect(status().isOk())
                .andReturn();
        String token3 = objectMapper.readTree(qr3Res.getResponse().getContentAsString()).get("qrToken").asText();

        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + dianaToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", token3,
                                "method", "QR"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("LATE"));

        // Close session (marks remaining Charlie as ABSENT)
        mockMvc.perform(post("/api/v1/sessions/" + sessionId + "/close")
                        .header("Authorization", "Bearer " + instToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"markRemainingAbsent\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));

        // Check-in on closed session rejected with SESSION_CLOSED
        mockMvc.perform(post("/api/v1/attendance/check-in")
                        .header("Authorization", "Bearer " + eveToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", token2,
                                "method", "QR"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SESSION_CLOSED"));

        // Instructor manually overrides Charlie from ABSENT to LATE with note
        mockMvc.perform(put("/api/v1/sessions/" + sessionId + "/attendance")
                        .header("Authorization", "Bearer " + instToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "studentId", stu3Id,
                                "status", "LATE",
                                "note", "+Excused transit delay"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LATE"))
                .andExpect(jsonPath("$.checkInMethod").value("INSTRUCTOR_MANUAL"));

        // Verify AuditEvent recorded ATTENDANCE_UPDATED with oldStatus & newStatus
        MvcResult auditRes = mockMvc.perform(get("/api/v1/audit-events?action=ATTENDANCE_UPDATED")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode auditItems = objectMapper.readTree(auditRes.getResponse().getContentAsString()).get("content");
        assertThat(auditItems.size()).isEqualTo(1);
        assertThat(auditItems.get(0).get("metadata").get("oldStatus").asText()).isEqualTo("ABSENT");
        assertThat(auditItems.get(0).get("metadata").get("newStatus").asText()).isEqualTo("LATE");

        // Verify CSV export contains records and escapes formula injection (= and + prefixed with ')
        MvcResult csvRes = mockMvc.perform(get("/api/v1/courses/" + courseId + "/attendance/export")
                        .header("Authorization", "Bearer " + instToken))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "text/csv;charset=UTF-8"))
                .andReturn();
        String csv = csvRes.getResponse().getContentAsString();
        assertThat(csv).contains("'=CMD|'/C calc'!A0");
        assertThat(csv).contains("'+Excused transit delay");
        assertThat(csv).contains("Alice Smith");
    }

    private String createUser(String adminToken, String name, String email, String staffId, String role) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", name,
                                "email", email,
                                "studentOrStaffId", staffId,
                                "role", role,
                                "password", "Pass#12345"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }
}
