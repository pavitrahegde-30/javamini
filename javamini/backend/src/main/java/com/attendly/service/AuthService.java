package com.attendly.service;

import com.attendly.config.AttendlyProperties;
import com.attendly.domain.RefreshToken;
import com.attendly.domain.User;
import com.attendly.exception.ForbiddenException;
import com.attendly.exception.ResourceNotFoundException;
import com.attendly.exception.UnauthorizedException;
import com.attendly.repository.RefreshTokenRepository;
import com.attendly.repository.UserRepository;
import com.attendly.security.JwtService;
import com.attendly.security.TokenHashService;
import com.attendly.web.dto.AuthResponse;
import com.attendly.web.dto.LoginRequest;
import com.attendly.web.dto.UserDto;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TokenHashService tokenHashService;
    private final AttendlyProperties properties;
    private final Clock clock;

    public AuthService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       TokenHashService tokenHashService,
                       AttendlyProperties properties,
                       Clock clock) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenHashService = tokenHashService;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional
    public AuthResult login(LoginRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UnauthorizedException("INVALID_CREDENTIALS", "Invalid email or password."));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException("INVALID_CREDENTIALS", "Invalid email or password.");
        }

        if (!user.isActive()) {
            throw new ForbiddenException("ACCOUNT_INACTIVE", "This account has been deactivated. Contact an administrator.");
        }

        return issueTokens(user);
    }

    @Transactional
    public AuthResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new UnauthorizedException("REFRESH_MISSING", "Refresh session is missing. Please sign in again.");
        }

        String hash = tokenHashService.sha256Hex(rawRefreshToken.trim());
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new UnauthorizedException("REFRESH_INVALID", "Session is invalid. Please sign in again."));

        Instant now = Instant.now(clock);
        if (existing.isRevoked() || !existing.getExpiresAt().isAfter(now)) {
            throw new UnauthorizedException("REFRESH_EXPIRED", "Session has expired. Please sign in again.");
        }

        User user = existing.getUser();
        if (!user.isActive()) {
            existing.setRevoked(true);
            refreshTokenRepository.save(existing);
            throw new ForbiddenException("ACCOUNT_INACTIVE", "This account has been deactivated.");
        }

        existing.setRevoked(true);
        refreshTokenRepository.save(existing);

        return issueTokens(user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String hash = tokenHashService.sha256Hex(rawRefreshToken.trim());
        refreshTokenRepository.findByTokenHash(hash).ifPresent(token -> {
            if (!token.isRevoked()) {
                token.setRevoked(true);
                refreshTokenRepository.save(token);
            }
        });
    }

    @Transactional(readOnly = true)
    public UserDto me(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        return UserDto.from(user);
    }

    private AuthResult issueTokens(User user) {
        Instant now = Instant.now(clock);
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefreshToken = tokenHashService.generateOpaqueToken();

        RefreshToken refreshToken = new RefreshToken(
                UUID.randomUUID(),
                user,
                tokenHashService.sha256Hex(rawRefreshToken),
                now.plus(properties.jwt().refreshTokenDays(), ChronoUnit.DAYS),
                now
        );
        refreshTokenRepository.save(refreshToken);

        AuthResponse response = new AuthResponse(
                accessToken,
                properties.jwt().accessTokenMinutes() * 60L,
                UserDto.from(user)
        );
        return new AuthResult(response, rawRefreshToken);
    }

    public record AuthResult(AuthResponse response, String rawRefreshToken) {
    }
}
