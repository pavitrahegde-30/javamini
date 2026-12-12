package com.attendly.service;

import com.attendly.config.AttendlyProperties;
import com.attendly.domain.RefreshToken;
import com.attendly.domain.User;
import com.attendly.domain.UserRole;
import com.attendly.exception.ConflictException;
import com.attendly.repository.RefreshTokenRepository;
import com.attendly.repository.UserRepository;
import com.attendly.security.JwtService;
import com.attendly.security.TokenHashService;
import com.attendly.web.dto.AuthResponse;
import com.attendly.web.dto.InitialAdminRequest;
import com.attendly.web.dto.UserDto;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class SetupService {

    private static final long BOOTSTRAP_ADVISORY_LOCK_KEY = 91827364501L;

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TokenHashService tokenHashService;
    private final AuditService auditService;
    private final AttendlyProperties properties;
    private final Clock clock;

    public SetupService(UserRepository userRepository,
                        RefreshTokenRepository refreshTokenRepository,
                        PasswordEncoder passwordEncoder,
                        JwtService jwtService,
                        TokenHashService tokenHashService,
                        AuditService auditService,
                        AttendlyProperties properties,
                        Clock clock) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenHashService = tokenHashService;
        this.auditService = auditService;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public boolean isInitialized() {
        return userRepository.count() > 0;
    }

    @Transactional
    public AuthService.AuthResult createInitialAdmin(InitialAdminRequest request) {
        userRepository.acquireAdvisoryLock(BOOTSTRAP_ADVISORY_LOCK_KEY);

        if (userRepository.count() > 0) {
            throw new ConflictException("SETUP_LOCKED",
                    "Initial administrator setup has already been completed and is permanently locked.");
        }

        Instant now = Instant.now(clock);
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String fullName = request.fullName().trim();
        String staffId = normalizeOptional(request.studentOrStaffId());

        User admin = new User(
                UUID.randomUUID(),
                email,
                fullName,
                staffId,
                passwordEncoder.encode(request.password()),
                UserRole.ADMIN,
                true,
                now
        );
        userRepository.save(admin);

        auditService.record(
                admin,
                "ADMIN_BOOTSTRAPPED",
                "USER",
                admin.getId(),
                Map.of("email", admin.getEmail())
        );

        String accessToken = jwtService.generateAccessToken(admin);
        String rawRefreshToken = tokenHashService.generateOpaqueToken();
        RefreshToken refreshToken = new RefreshToken(
                UUID.randomUUID(),
                admin,
                tokenHashService.sha256Hex(rawRefreshToken),
                now.plus(properties.jwt().refreshTokenDays(), ChronoUnit.DAYS),
                now
        );
        refreshTokenRepository.save(refreshToken);

        AuthResponse response = new AuthResponse(
                accessToken,
                properties.jwt().accessTokenMinutes() * 60L,
                UserDto.from(admin)
        );
        return new AuthService.AuthResult(response, rawRefreshToken);
    }

    private String normalizeOptional(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
