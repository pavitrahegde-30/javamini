package com.attendly.security;

import com.attendly.config.AttendlyProperties;
import io.github.bucket4j.Bucket;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class RateLimiterService {

    private static final int MAX_BUCKETS = 10_000;

    private final AttendlyProperties properties;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    public RateLimiterService(AttendlyProperties properties) {
        this.properties = properties;
    }

    public boolean tryConsumeAuth(String clientKey) {
        return tryConsume("auth:" + clientKey, properties.rateLimit().authPerMinute());
    }

    public boolean tryConsumeSetup(String clientKey) {
        return tryConsume("setup:" + clientKey, properties.rateLimit().setupPerMinute());
    }

    public boolean tryConsumeCheckIn(String clientKey) {
        return tryConsume("checkin:" + clientKey, properties.rateLimit().checkInPerMinute());
    }

    private boolean tryConsume(String key, int limitPerMinute) {
        if (limitPerMinute <= 0) {
            return true;
        }
        if (buckets.size() > MAX_BUCKETS) {
            buckets.clear();
        }
        Bucket bucket = buckets.computeIfAbsent(key, k -> Bucket.builder()
                .addLimit(limit -> limit.capacity(limitPerMinute)
                        .refillGreedy(limitPerMinute, Duration.ofMinutes(1)))
                .build());
        return bucket.tryConsume(1);
    }
}
