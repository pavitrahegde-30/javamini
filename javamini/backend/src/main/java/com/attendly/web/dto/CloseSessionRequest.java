package com.attendly.web.dto;

public record CloseSessionRequest(
        Boolean markRemainingAbsent
) {
}
