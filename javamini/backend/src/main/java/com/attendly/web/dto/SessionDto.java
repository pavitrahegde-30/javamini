package com.attendly.web.dto;

import com.attendly.domain.AttendanceSession;
import com.attendly.domain.SessionStatus;

import java.time.Instant;
import java.util.UUID;

public record SessionDto(
        UUID id,
        UUID courseId,
        String courseCode,
        String courseTitle,
        UUID createdById,
        String createdByName,
        SessionStatus status,
        Instant startedAt,
        Instant endedAt,
        int lateAfterMinutes,
        int qrRotationSeconds,
        long checkedInCount,
        long enrolledCount
) {
    public static SessionDto from(AttendanceSession s, long checkedInCount, long enrolledCount) {
        return new SessionDto(
                s.getId(),
                s.getCourse().getId(),
                s.getCourse().getCode(),
                s.getCourse().getTitle(),
                s.getCreatedBy().getId(),
                s.getCreatedBy().getFullName(),
                s.getStatus(),
                s.getStartedAt(),
                s.getEndedAt(),
                s.getLateAfterMinutes(),
                s.getQrRotationSeconds(),
                checkedInCount,
                enrolledCount
        );
    }
}
