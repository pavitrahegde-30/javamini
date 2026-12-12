-- Attendly Initial Schema (PostgreSQL 16)
-- Zero business data is seeded by migrations.

CREATE TABLE users (
    id                  UUID PRIMARY KEY,
    email               VARCHAR(255) NOT NULL,
    full_name           VARCHAR(150) NOT NULL,
    student_or_staff_id VARCHAR(64)  NULL,
    password_hash       VARCHAR(255) NOT NULL,
    role                VARCHAR(20)  NOT NULL,
    active              BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ  NOT NULL,
    updated_at          TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT uq_users_student_or_staff_id UNIQUE (student_or_staff_id),
    CONSTRAINT chk_users_email_lowercase CHECK (email = LOWER(email)),
    CONSTRAINT chk_users_role CHECK (role IN ('ADMIN', 'INSTRUCTOR', 'STUDENT'))
);

CREATE INDEX idx_users_role_active ON users (role, active);

CREATE TABLE refresh_tokens (
    id          UUID PRIMARY KEY,
    user_id     UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash  VARCHAR(64)  NOT NULL,
    expires_at  TIMESTAMPTZ  NOT NULL,
    revoked     BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash)
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_expires_at ON refresh_tokens (expires_at);

CREATE TABLE courses (
    id            UUID PRIMARY KEY,
    code          VARCHAR(32)  NOT NULL,
    title         VARCHAR(200) NOT NULL,
    term          VARCHAR(64)  NOT NULL,
    instructor_id UUID         NOT NULL REFERENCES users (id),
    active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL,
    updated_at    TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_courses_code UNIQUE (code)
);

CREATE INDEX idx_courses_instructor_active ON courses (instructor_id, active);

CREATE TABLE enrollments (
    id          UUID PRIMARY KEY,
    course_id   UUID        NOT NULL REFERENCES courses (id),
    student_id  UUID        NOT NULL REFERENCES users (id),
    active      BOOLEAN     NOT NULL DEFAULT TRUE,
    enrolled_at TIMESTAMPTZ NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_enrollments_course_student UNIQUE (course_id, student_id)
);

CREATE INDEX idx_enrollments_course_active ON enrollments (course_id, active);
CREATE INDEX idx_enrollments_student_active ON enrollments (student_id, active);

CREATE TABLE attendance_sessions (
    id                   UUID PRIMARY KEY,
    course_id            UUID        NOT NULL REFERENCES courses (id),
    created_by           UUID        NOT NULL REFERENCES users (id),
    status               VARCHAR(16) NOT NULL,
    started_at           TIMESTAMPTZ NOT NULL,
    ended_at             TIMESTAMPTZ NULL,
    late_after_minutes   INTEGER     NOT NULL,
    qr_rotation_seconds  INTEGER     NOT NULL,
    created_at           TIMESTAMPTZ NOT NULL,
    updated_at           TIMESTAMPTZ NOT NULL,
    CONSTRAINT chk_sessions_status CHECK (status IN ('OPEN', 'CLOSED')),
    CONSTRAINT chk_sessions_late_minutes CHECK (late_after_minutes >= 0 AND late_after_minutes <= 1440),
    CONSTRAINT chk_sessions_qr_rotation CHECK (qr_rotation_seconds >= 5 AND qr_rotation_seconds <= 300),
    CONSTRAINT chk_sessions_ended_consistency CHECK (
        (status = 'OPEN' AND ended_at IS NULL) OR
        (status = 'CLOSED' AND ended_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_open_session_per_course
    ON attendance_sessions (course_id)
    WHERE status = 'OPEN';

CREATE INDEX idx_sessions_course_started ON attendance_sessions (course_id, started_at DESC);

CREATE TABLE qr_tokens (
    id         UUID PRIMARY KEY,
    session_id UUID        NOT NULL REFERENCES attendance_sessions (id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL,
    issued_at  TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked    BOOLEAN     NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_qr_tokens_hash UNIQUE (token_hash),
    CONSTRAINT chk_qr_tokens_expiry CHECK (expires_at > issued_at)
);

CREATE INDEX idx_qr_tokens_session_active ON qr_tokens (session_id, revoked, expires_at);

CREATE TABLE attendance_records (
    id              UUID PRIMARY KEY,
    session_id      UUID         NOT NULL REFERENCES attendance_sessions (id) ON DELETE CASCADE,
    student_id      UUID         NOT NULL REFERENCES users (id),
    status          VARCHAR(16)  NOT NULL,
    check_in_method VARCHAR(24)  NOT NULL,
    checked_in_at   TIMESTAMPTZ  NOT NULL,
    recorded_by     UUID         NOT NULL REFERENCES users (id),
    note            VARCHAR(500) NULL,
    created_at      TIMESTAMPTZ  NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_attendance_session_student UNIQUE (session_id, student_id),
    CONSTRAINT chk_attendance_status CHECK (status IN ('PRESENT', 'LATE', 'ABSENT')),
    CONSTRAINT chk_attendance_method CHECK (check_in_method IN ('QR', 'MANUAL_CODE', 'INSTRUCTOR_MANUAL'))
);

CREATE INDEX idx_attendance_session ON attendance_records (session_id);
CREATE INDEX idx_attendance_student_time ON attendance_records (student_id, checked_in_at DESC);
CREATE INDEX idx_attendance_status ON attendance_records (status);

CREATE TABLE audit_events (
    id          UUID PRIMARY KEY,
    actor_id    UUID        NOT NULL REFERENCES users (id),
    action      VARCHAR(64) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id   UUID        NOT NULL,
    metadata    JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_audit_entity ON audit_events (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_actor ON audit_events (actor_id, created_at DESC);
CREATE INDEX idx_audit_created_at ON audit_events (created_at DESC);

CREATE OR REPLACE FUNCTION prevent_audit_events_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_events is append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_events_immutable
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_events_mutation();
