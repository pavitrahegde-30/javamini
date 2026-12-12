package com.attendly.web.dto;

import com.attendly.domain.AttendanceStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record ManualAttendanceRequest(
        @NotNull(message = "Student is required")
        UUID studentId,

        @NotNull(message = "Attendance status is required")
        AttendanceStatus status,

        @Size(max = 500, message = "Note must be at most 500 characters")
        String note
) {
}
