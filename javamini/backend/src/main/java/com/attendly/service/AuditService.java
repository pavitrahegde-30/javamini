package com.attendly.service;

import com.attendly.domain.AuditEvent;
import com.attendly.domain.User;
import com.attendly.repository.AuditEventRepository;
import com.attendly.web.dto.AuditEventDto;
import com.attendly.web.dto.PageResponse;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AuditService {

    private final AuditEventRepository auditEventRepository;
    private final Clock clock;

    public AuditService(AuditEventRepository auditEventRepository, Clock clock) {
        this.auditEventRepository = auditEventRepository;
        this.clock = clock;
    }

    @Transactional
    public void record(User actor, String action, String entityType, UUID entityId, Map<String, Object> metadata) {
        AuditEvent event = new AuditEvent(
                UUID.randomUUID(),
                actor,
                action,
                entityType,
                entityId,
                metadata != null ? metadata : Map.of(),
                Instant.now(clock)
        );
        auditEventRepository.save(event);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditEventDto> list(String action, String entityType, UUID entityId, Pageable pageable) {
        Specification<AuditEvent> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (action != null && !action.isBlank()) {
                predicates.add(cb.equal(root.get("action"), action.trim()));
            }
            if (entityType != null && !entityType.isBlank()) {
                predicates.add(cb.equal(root.get("entityType"), entityType.trim()));
            }
            if (entityId != null) {
                predicates.add(cb.equal(root.get("entityId"), entityId));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        return PageResponse.from(auditEventRepository.findAll(spec, pageable).map(AuditEventDto::from));
    }
}
