package com.attendly.service;

import com.attendly.domain.User;
import com.attendly.domain.UserRole;
import com.attendly.exception.BadRequestException;
import com.attendly.exception.ConflictException;
import com.attendly.exception.ResourceNotFoundException;
import com.attendly.repository.RefreshTokenRepository;
import com.attendly.repository.UserRepository;
import com.attendly.web.dto.CreateUserRequest;
import com.attendly.web.dto.PageResponse;
import com.attendly.web.dto.UpdateUserRequest;
import com.attendly.web.dto.UserDto;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final Clock clock;

    public UserService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordEncoder passwordEncoder,
                       AuditService auditService,
                       Clock clock) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<UserDto> listUsers(String search, UserRole role, Boolean active, Pageable pageable) {
        Specification<User> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("fullName")), pattern),
                        cb.like(cb.lower(root.get("email")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("studentOrStaffId"), "")), pattern)
                ));
            }
            if (role != null) {
                predicates.add(cb.equal(root.get("role"), role));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        return PageResponse.from(userRepository.findAll(spec, pageable).map(UserDto::from));
    }

    @Transactional(readOnly = true)
    public List<UserDto> listActiveByRole(UserRole role) {
        return userRepository.findAllByRoleAndActiveTrueOrderByFullNameAsc(role)
                .stream()
                .map(UserDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public UserDto getUser(UUID id) {
        return UserDto.from(requireUser(id));
    }

    @Transactional
    public UserDto createUser(CreateUserRequest request, UUID actorId) {
        User actor = requireUser(actorId);
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String fullName = request.fullName().trim();
        String staffId = normalizeOptional(request.studentOrStaffId());

        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("EMAIL_TAKEN", "A user with this email address already exists.");
        }
        if (staffId != null && userRepository.existsByStudentOrStaffId(staffId)) {
            throw new ConflictException("ID_TAKEN", "This student or staff ID is already assigned to another user.");
        }

        Instant now = Instant.now(clock);
        User created = new User(
                UUID.randomUUID(),
                email,
                fullName,
                staffId,
                passwordEncoder.encode(request.password()),
                request.role(),
                true,
                now
        );
        userRepository.save(created);

        auditService.record(actor, "USER_CREATED", "USER", created.getId(), Map.of(
                "email", created.getEmail(),
                "role", created.getRole().name()
        ));
        return UserDto.from(created);
    }

    @Transactional
    public UserDto updateUser(UUID id, UpdateUserRequest request, UUID actorId) {
        User actor = requireUser(actorId);
        User user = requireUser(id);

        if (id.equals(actorId) && Boolean.FALSE.equals(request.active())) {
            throw new BadRequestException("CANNOT_DEACTIVATE_SELF", "You cannot deactivate your own administrator account.");
        }

        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String fullName = request.fullName().trim();
        String staffId = normalizeOptional(request.studentOrStaffId());

        if (userRepository.existsByEmailAndIdNot(email, id)) {
            throw new ConflictException("EMAIL_TAKEN", "A user with this email address already exists.");
        }
        if (staffId != null && userRepository.existsByStudentOrStaffIdAndIdNot(staffId, id)) {
            throw new ConflictException("ID_TAKEN", "This student or staff ID is already assigned to another user.");
        }

        boolean wasActive = user.isActive();
        boolean newActive = Boolean.TRUE.equals(request.active());

        user.setFullName(fullName);
        user.setEmail(email);
        user.setStudentOrStaffId(staffId);
        user.setRole(request.role());
        user.setActive(newActive);
        if (request.newPassword() != null && !request.newPassword().isBlank()) {
            user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        }
        user.setUpdatedAt(Instant.now(clock));
        userRepository.save(user);

        if (wasActive && !newActive) {
            refreshTokenRepository.revokeAllActiveByUserId(user.getId());
            auditService.record(actor, "USER_DEACTIVATED", "USER", user.getId(), Map.of(
                    "email", user.getEmail()
            ));
        } else {
            auditService.record(actor, "USER_UPDATED", "USER", user.getId(), Map.of(
                    "email", user.getEmail(),
                    "role", user.getRole().name(),
                    "active", user.isActive()
            ));
        }
        return UserDto.from(user);
    }

    public User requireUser(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
    }

    private String normalizeOptional(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
