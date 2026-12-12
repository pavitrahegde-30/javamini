package com.attendly.web.dto;

import com.attendly.domain.AttendanceStatus;
import com.attendly.domain.CheckInMethod;

import java.time.Instant;
import java.util.UUID;

public record SessionRosterEntryDto(
        UUID studentId,
        String studentName,
        String studentEmail,
        String studentOrStaffId,
        UUID recordId,
        AttendanceStatus status,
        CheckInMethod checkInMethod,
        Instant checkedInAt,
        String note
) {
}
