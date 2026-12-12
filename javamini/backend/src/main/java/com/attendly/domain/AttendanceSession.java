package com.attendly.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "attendance_sessions")
public class AttendanceSession {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "course_id", nullable = false)
    private Course course;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private SessionStatus status;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Column(name = "late_after_minutes", nullable = false)
    private int lateAfterMinutes;

    @Column(name = "qr_rotation_seconds", nullable = false)
    private int qrRotationSeconds;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AttendanceSession() {
    }

    public AttendanceSession(UUID id, Course course, User createdBy, Instant startedAt,
                             int lateAfterMinutes, int qrRotationSeconds, Instant now) {
        this.id = id;
        this.course = course;
        this.createdBy = createdBy;
        this.status = SessionStatus.OPEN;
        this.startedAt = startedAt;
        this.lateAfterMinutes = lateAfterMinutes;
        this.qrRotationSeconds = qrRotationSeconds;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public Course getCourse() {
        return course;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public SessionStatus getStatus() {
        return status;
    }

    public void setStatus(SessionStatus status) {
        this.status = status;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getEndedAt() {
        return endedAt;
    }

    public void setEndedAt(Instant endedAt) {
        this.endedAt = endedAt;
    }

    public int getLateAfterMinutes() {
        return lateAfterMinutes;
    }

    public int getQrRotationSeconds() {
        return qrRotationSeconds;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
