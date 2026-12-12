package com.attendly.web;

import com.attendly.security.AuthenticatedUser;
import com.attendly.service.SessionService;
import com.attendly.web.dto.*;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class SessionController {

    private final SessionService sessionService;

    public SessionController(SessionService sessionService) {
        this.sessionService = sessionService;
    }

    @GetMapping("/sessions/open")
    public List<SessionDto> listOpenSessions(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return sessionService.listOpenSessionsForUser(currentUser);
    }

    @GetMapping("/courses/{courseId}/sessions")
    public PageResponse<SessionDto> listCourseSessions(
            @PathVariable UUID courseId,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PageableDefault(size = 20, sort = "startedAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return sessionService.listCourseSessions(courseId, currentUser, pageable);
    }

    @PostMapping("/courses/{courseId}/sessions")
    @PreAuthorize("hasRole('INSTRUCTOR')")
    public ResponseEntity<SessionDto> startSession(
            @PathVariable UUID courseId,
            @Valid @RequestBody(required = false) StartSessionRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(sessionService.startSession(courseId, request, currentUser));
    }

    @GetMapping("/sessions/{sessionId}")
    public SessionDto getSession(
            @PathVariable UUID sessionId,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return sessionService.getSession(sessionId, currentUser);
    }

    @GetMapping("/sessions/{sessionId}/qr")
    @PreAuthorize("hasRole('INSTRUCTOR')")
    public SessionQrDto getCurrentQr(
            @PathVariable UUID sessionId,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return sessionService.getCurrentQr(sessionId, currentUser);
    }

    @PostMapping("/sessions/{sessionId}/close")
    @PreAuthorize("hasRole('INSTRUCTOR')")
    public SessionDto closeSession(
            @PathVariable UUID sessionId,
            @RequestBody(required = false) CloseSessionRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return sessionService.closeSession(sessionId, request, currentUser);
    }
}
