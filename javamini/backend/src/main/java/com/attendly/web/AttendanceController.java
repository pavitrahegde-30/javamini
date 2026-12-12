package com.attendly.web;

import com.attendly.domain.AttendanceStatus;
import com.attendly.security.AuthenticatedUser;
import com.attendly.service.AttendanceService;
import com.attendly.web.dto.*;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class AttendanceController {

    private final AttendanceService attendanceService;

    public AttendanceController(AttendanceService attendanceService) {
        this.attendanceService = attendanceService;
    }

    @PostMapping("/attendance/check-in")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<AttendanceRecordDto> checkIn(
            @Valid @RequestBody CheckInRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(attendanceService.checkIn(request, currentUser));
    }

    @GetMapping("/attendance")
    public PageResponse<AttendanceRecordDto> queryAttendance(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam(required = false) UUID courseId,
            @RequestParam(required = false) UUID sessionId,
            @RequestParam(required = false) AttendanceStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "checkedInAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return attendanceService.queryAttendance(currentUser, courseId, sessionId, status, from, to, search, pageable);
    }

    @GetMapping("/sessions/{sessionId}/roster")
    @PreAuthorize("hasAnyRole('ADMIN', 'INSTRUCTOR')")
    public List<SessionRosterEntryDto> getSessionRoster(
            @PathVariable UUID sessionId,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return attendanceService.getSessionRoster(sessionId, currentUser);
    }

    @PutMapping("/sessions/{sessionId}/attendance")
    @PreAuthorize("hasRole('INSTRUCTOR')")
    public AttendanceRecordDto manualOverride(
            @PathVariable UUID sessionId,
            @Valid @RequestBody ManualAttendanceRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return attendanceService.manualOverride(sessionId, request, currentUser);
    }

    @GetMapping("/courses/{courseId}/attendance/export")
    @PreAuthorize("hasAnyRole('ADMIN', 'INSTRUCTOR')")
    public ResponseEntity<byte[]> exportCsv(
            @PathVariable UUID courseId,
            @RequestParam(required = false) AttendanceStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String search,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        AttendanceService.CsvExportResult csv = attendanceService.exportCourseCsv(
                courseId, status, from, to, search, currentUser);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(new MediaType("text", "csv", StandardCharsets.UTF_8));
        headers.setContentDisposition(ContentDisposition.attachment().filename(csv.filename()).build());
        return ResponseEntity.ok()
                .headers(headers)
                .body(csv.content().getBytes(StandardCharsets.UTF_8));
    }
}
