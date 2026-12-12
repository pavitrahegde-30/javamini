package com.attendly.web.dto;

import com.attendly.domain.AttendanceRecord;
import com.attendly.domain.AttendanceStatus;
import com.attendly.domain.CheckInMethod;

import java.time.Instant;
import java.util.UUID;

public record AttendanceRecordDto(
        UUID id,
        UUID sessionId,
        UUID courseId,
        String courseCode,
        String courseTitle,
        Instant sessionStartedAt,
        UUID studentId,
        String studentName,
        String studentEmail,
        String studentOrStaffId,
        AttendanceStatus status,
        CheckInMethod checkInMethod,
        Instant checkedInAt,
        UUID recordedById,
        String recordedByName,
        String note
) {
    public static AttendanceRecordDto from(AttendanceRecord r) {
        return new AttendanceRecordDto(
                r.getId(),
                r.getSession().getId(),
                r.getSession().getCourse().getId(),
                r.getSession().getCourse().getCode(),
                r.getSession().getCourse().getTitle(),
                r.getSession().getStartedAt(),
                r.getStudent().getId(),
                r.getStudent().getFullName(),
                r.getStudent().getEmail(),
                r.getStudent().getStudentOrStaffId(),
                r.getStatus(),
                r.getCheckInMethod(),
                r.getCheckedInAt(),
                r.getRecordedBy().getId(),
                r.getRecordedBy().getFullName(),
                r.getNote()
        );
    }
}
