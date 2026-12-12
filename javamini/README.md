# Attendly — Student Attendance Platform

Attendly is a full-stack student attendance management web application built with **Java / Spring Boot**, **PostgreSQL 16 (Flyway)**, and **React + TypeScript (Vite)**.

The database, Flyway migrations, backend startup, and frontend UI start **completely empty** with zero preloaded business data or demo accounts. On first run, Attendly serves a one-time **Initial Admin Setup** flow that permanently locks itself once the first administrator account is created.

---

## Architecture Overview

```text
attendly/
├── backend/                     # Spring Boot 3.4.5 REST API (Java 17/21, Maven Wrapper)
│   ├── src/main/java/com/attendly/
│   │   ├── config/              # Properties, ClockConfig, OpenApiConfig
│   │   ├── domain/              # JPA entities & enums
│   │   ├── repository/          # Spring Data JPA repositories & specifications
│   │   ├── security/            # JWT auth, immediate active check, Bucket4j rate limiter, CORS/headers
│   │   ├── service/             # Setup, Auth, Users, Courses, Enrollments, Sessions/QR, Attendance, Audit
│   │   ├── web/                 # REST controllers & DTOs
│   │   └── exception/           # Structured ApiError responses
│   └── src/main/resources/
│       ├── application.yml
│       └── db/migration/V1__init_schema.sql
├── frontend/                    # React 18 + TypeScript (strict) + Vite + Tailwind CSS
│   └── src/
│       ├── api/                 # Typed fetch client + in-memory JWT + cookie refresh flow
│       ├── context/             # AuthContext & first-run setup detection
│       ├── components/          # QR canvas renderer, lazy camera QR scanner, accessible badges & toasts
│       └── pages/               # SetupPage, LoginPage, AdminDashboard, InstructorDashboard, StudentDashboard
├── docker-compose.yml           # PostgreSQL 16 + Backend + Frontend (Nginx)
└── .env.example                 # Documented environment variables
```

### Key Design Decisions
- **First-Run Bootstrap:** `GET /api/v1/setup/status` returns `{"initialized": false}` when `users` is empty. `POST /api/v1/setup/admin` acquires a PostgreSQL transaction advisory lock (`pg_advisory_xact_lock`), verifies `count == 0`, creates the initial `ADMIN` account, writes an `ADMIN_BOOTSTRAPPED` audit event, and permanently rejects subsequent requests with `409 Conflict`.
- **Authentication & Immediate Deactivation:** Short-lived stateless JWT access tokens (stored in memory on the frontend) paired with rotating 256-bit opaque refresh tokens stored as SHA-256 hashes in PostgreSQL (`refresh_tokens`) and delivered via `HttpOnly` cookies. Every authenticated request validates `active = true` against the database so deactivated users are blocked immediately.
- **Rotating QR Tokens & Grace Window:** Each `qr_tokens` row stores only the SHA-256 hash of a 256-bit `SecureRandom` opaque token. Instructors poll `GET /api/v1/sessions/{id}/qr`, which rotates tokens lazily at `qrRotationSeconds` without revoking the prior token until `expiresAt + qrGraceWindowSeconds` (default `10s`). Closing a session immediately revokes all session QR tokens and optionally marks remaining enrolled students `ABSENT`.
- **Database Invariants (`V1__init_schema.sql`):**
  - Partial unique index `uq_open_session_per_course` ensures at most one `OPEN` session per course.
  - `UNIQUE (session_id, student_id)` on `attendance_records` prevents duplicate check-ins.
  - PostgreSQL trigger `trg_audit_events_immutable` enforces append-only immutability on `audit_events`.
  - All timestamps use `TIMESTAMPTZ` in UTC.
- **Security Hardening:** Role-based `@PreAuthorize` + service ownership checks, Bucket4j rate limiting on `/api/v1/auth/**`, `/api/v1/setup/**`, and `/api/v1/attendance/check-in`, structured error payloads without stack/SQL leaks, and RFC 4180 CSV export with formula-injection escaping (`'`).

---

## Configuration (`.env`)

Copy `.env.example` to `.env` before running locally or via Docker Compose:

```bash
cp .env.example .env
```

| Variable | Default | Description |
| --- | --- | --- |
| `POSTGRES_DB` | `attendly` | PostgreSQL database name |
| `POSTGRES_USER` | `attendly` | PostgreSQL username |
| `POSTGRES_PASSWORD` | `attendly_dev_password` | PostgreSQL password |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5432/attendly` | JDBC connection URL |
| `ATTENDLY_JWT_SECRET` | dev fallback | >= 32-byte HMAC secret for JWT signing |
| `ATTENDLY_ACCESS_TOKEN_MINUTES` | `15` | Access token lifetime in minutes |
| `ATTENDLY_REFRESH_TOKEN_DAYS` | `7` | Refresh cookie lifetime in days |
| `ATTENDLY_COOKIE_SECURE` | `false` | Set `true` behind HTTPS in production |
| `ATTENDLY_COOKIE_SAME_SITE` | `Lax` | Refresh cookie `SameSite` policy |
| `ATTENDLY_CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Allowed frontend origins |
| `ATTENDLY_DEFAULT_LATE_AFTER_MINUTES` | `10` | Default minutes before check-in is `LATE` |
| `ATTENDLY_DEFAULT_QR_ROTATION_SECONDS` | `30` | Default QR rotation interval |
| `ATTENDLY_QR_GRACE_WINDOW_SECONDS` | `10` | Grace overlap after QR rotation |

---

## Running Locally

### Option A: Docker Compose (PostgreSQL 16 + Backend + Frontend)
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/swagger-ui.html`

### Option B: Local Development (without Docker)
If Docker or PostgreSQL is not running locally, point `SPRING_DATASOURCE_*` to any PostgreSQL 16 instance. Flyway runs `V1__init_schema.sql` automatically on startup.

> **Environment note:** The local build uses **Java 17** (`pom.xml` targets `java.version=17`, fully compatible with the Java 21 runtime in `backend/Dockerfile`), and backend automated integration tests use **Zonky Embedded PostgreSQL 16.4** (`io.zonky.test:embedded-postgres`) so all PostgreSQL 16 constraints, triggers, JSONB columns, and Flyway migrations are verified without requiring Docker.

**Backend:**
```bash
cd backend
./mvnw spring-boot:run
```
(On Windows PowerShell: `.\mvnw.cmd spring-boot:run`)

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```
- Frontend Dev Server: `http://localhost:5173` (proxies `/api/*` to `http://localhost:8080`)
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`

---

## Verification & Test Commands

**Backend (compile, unit & PostgreSQL 16 integration tests, package):**
```bash
cd backend
./mvnw verify
```
(On Windows PowerShell: `.\mvnw.cmd verify`)

**Frontend (TypeScript typecheck, ESLint, Vitest + React Testing Library, production Vite build):**
```bash
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
```
