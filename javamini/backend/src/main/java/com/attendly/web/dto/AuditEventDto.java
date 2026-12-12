package com.attendly.web.dto;

import com.attendly.domain.AuditEvent;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record AuditEventDto(
        UUID id,
        UUID actorId,
        String actorName,
        String actorEmail,
        String action,
        String entityType,
        UUID entityId,
        Map<String, Object> metadata,
        Instant createdAt
) {
    public static AuditEventDto from(AuditEvent e) {
        return new AuditEventDto(
                e.getId(),
                e.getActor().getId(),
                e.getActor().getFullName(),
                e.getActor().getEmail(),
                e.getAction(),
                e.getEntityType(),
                e.getEntityId(),
                e.getMetadata(),
                e.getCreatedAt()
        );
    }
}
