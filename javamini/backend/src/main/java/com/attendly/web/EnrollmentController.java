package com.attendly.web;

import com.attendly.security.AuthenticatedUser;
import com.attendly.service.EnrollmentService;
import com.attendly.web.dto.EnrollStudentRequest;
import com.attendly.web.dto.EnrollmentDto;
import com.attendly.web.dto.UpdateEnrollmentStatusRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class EnrollmentController {

    private final EnrollmentService enrollmentService;

    public EnrollmentController(EnrollmentService enrollmentService) {
        this.enrollmentService = enrollmentService;
    }

    @GetMapping("/courses/{courseId}/enrollments")
    @PreAuthorize("hasAnyRole('ADMIN', 'INSTRUCTOR')")
    public List<EnrollmentDto> listCourseEnrollments(
            @PathVariable UUID courseId,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return enrollmentService.listCourseEnrollments(courseId, currentUser);
    }

    @PostMapping("/courses/{courseId}/enrollments")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EnrollmentDto> enrollStudent(
            @PathVariable UUID courseId,
            @Valid @RequestBody EnrollStudentRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(enrollmentService.enrollStudent(courseId, request, currentUser.id()));
    }

    @PatchMapping("/enrollments/{enrollmentId}")
    @PreAuthorize("hasRole('ADMIN')")
    public EnrollmentDto updateEnrollmentStatus(
            @PathVariable UUID enrollmentId,
            @Valid @RequestBody UpdateEnrollmentStatusRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return enrollmentService.updateEnrollmentStatus(enrollmentId, request.active(), currentUser.id());
    }
}
