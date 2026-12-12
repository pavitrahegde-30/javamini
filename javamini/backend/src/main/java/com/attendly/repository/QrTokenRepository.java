package com.attendly.repository;

import com.attendly.domain.QrToken;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface QrTokenRepository extends JpaRepository<QrToken, UUID> {

    @EntityGraph(attributePaths = {"session", "session.course"})
    Optional<QrToken> findWithSessionByTokenHash(String tokenHash);

    @Modifying
    @Query("UPDATE QrToken q SET q.revoked = true WHERE q.session.id = :sessionId AND q.revoked = false")
    int revokeAllBySessionId(@Param("sessionId") UUID sessionId);
}
