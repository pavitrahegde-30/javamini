package com.attendly;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AdminCrudAndRbacIntegrationTest extends PostgresTestBase {

    private String bootstrapAdmin() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/setup/admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Admin User",
                                "email", "admin@attendly.edu",
                                "password", "AdminPass#123"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private String createUserAndLogin(String adminToken, String name, String email, String role) throws Exception {
        mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", name,
                                "email", email,
                                "role", role,
                                "password", "UserPass#123"
                        ))))
                .andExpect(status().isCreated());

        MvcResult loginRes = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "UserPass#123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(loginRes.getResponse().getContentAsString()).get("accessToken").asText();
    }

    @Test
    void enforcesStrictRbacAcrossAdminInstructorAndStudentEndpoints() throws Exception {
        String adminToken = bootstrapAdmin();

        // Create two instructors and two students
        MvcResult inst1Res = mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Prof. One",
                                "email", "prof1@attendly.edu",
                                "role", "INSTRUCTOR",
                                "password", "UserPass#123"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String inst1Id = objectMapper.readTree(inst1Res.getResponse().getContentAsString()).get("id").asText();

        String inst2Token = createUserAndLogin(adminToken, "Prof. Two", "prof2@attendly.edu", "INSTRUCTOR");

        MvcResult stu1Res = mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Student One",
                                "email", "stu1@attendly.edu",
                                "studentOrStaffId", "S101",
                                "role", "STUDENT",
                                "password", "UserPass#123"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String stu1Id = objectMapper.readTree(stu1Res.getResponse().getContentAsString()).get("id").asText();

        String stu1Token = objectMapper.readTree(mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "stu1@attendly.edu",
                                "password", "UserPass#123"
                        ))))
                .andReturn().getResponse().getContentAsString()).get("accessToken").asText();

        // Create course assigned to Prof. One
        MvcResult courseRes = mockMvc.perform(post("/api/v1/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "cs101",
                                "title", "Intro to Systems",
                                "term", "Fall 2026",
                                "instructorId", inst1Id
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("CS101"))
                .andReturn();
        String courseId = objectMapper.readTree(courseRes.getResponse().getContentAsString()).get("id").asText();

        // Update course
        mockMvc.perform(put("/api/v1/courses/" + courseId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "CS101",
                                "title", "Introduction to Systems",
                                "term", "Fall 2026",
                                "instructorId", inst1Id,
                                "active", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Introduction to Systems"));

        // Negative RBAC: Student cannot access admin/instructor routes
        mockMvc.perform(get("/api/v1/users").header("Authorization", "Bearer " + stu1Token))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/courses")
                        .header("Authorization", "Bearer " + stu1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/courses/" + courseId + "/sessions")
                        .header("Authorization", "Bearer " + stu1Token))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/courses/" + courseId + "/attendance/export")
                        .header("Authorization", "Bearer " + stu1Token))
                .andExpect(status().isForbidden());
        // Unenrolled student cannot view course
        mockMvc.perform(get("/api/v1/courses/" + courseId).header("Authorization", "Bearer " + stu1Token))
                .andExpect(status().isForbidden());

        // Negative RBAC: Instructor 2 cannot manage Instructor 1's course or access admin users
        mockMvc.perform(get("/api/v1/users").header("Authorization", "Bearer " + inst2Token))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/courses/" + courseId).header("Authorization", "Bearer " + inst2Token))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/courses/" + courseId + "/sessions")
                        .header("Authorization", "Bearer " + inst2Token))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/courses/" + courseId + "/attendance/export")
                        .header("Authorization", "Bearer " + inst2Token))
                .andExpect(status().isForbidden());

        // Enroll student, drop, and re-enroll
        MvcResult enrRes = mockMvc.perform(post("/api/v1/courses/" + courseId + "/enrollments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("studentId", stu1Id))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.active").value(true))
                .andReturn();
        String enrollmentId = objectMapper.readTree(enrRes.getResponse().getContentAsString()).get("id").asText();

        // Enrolled student CAN now view course
        mockMvc.perform(get("/api/v1/courses/" + courseId).header("Authorization", "Bearer " + stu1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("CS101"));

        // Drop enrollment
        mockMvc.perform(patch("/api/v1/enrollments/" + enrollmentId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("active", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // Re-enroll via POST reactivates cleanly
        mockMvc.perform(post("/api/v1/courses/" + courseId + "/enrollments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("studentId", stu1Id))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.active").value(true));

        JsonNode coursesPage = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/courses").header("Authorization", "Bearer " + adminToken))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        org.assertj.core.api.Assertions.assertThat(coursesPage.get("totalElements").asInt()).isEqualTo(1);
    }
}
