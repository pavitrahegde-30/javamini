package com.attendly.web;

import com.attendly.service.AuthService;
import com.attendly.service.SetupService;
import com.attendly.web.dto.AuthResponse;
import com.attendly.web.dto.InitialAdminRequest;
import com.attendly.web.dto.SetupStatusResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/setup")
public class SetupController {

    private final SetupService setupService;
    private final CookieHelper cookieHelper;

    public SetupController(SetupService setupService, CookieHelper cookieHelper) {
        this.setupService = setupService;
        this.cookieHelper = cookieHelper;
    }

    @GetMapping("/status")
    public SetupStatusResponse status() {
        return new SetupStatusResponse(setupService.isInitialized());
    }

    @PostMapping("/admin")
    public ResponseEntity<AuthResponse> createInitialAdmin(@Valid @RequestBody InitialAdminRequest request) {
        AuthService.AuthResult result = setupService.createInitialAdmin(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, cookieHelper.buildRefreshCookie(result.rawRefreshToken()).toString())
                .body(result.response());
    }
}
