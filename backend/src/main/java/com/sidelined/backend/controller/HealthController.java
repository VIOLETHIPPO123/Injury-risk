package com.sidelined.backend.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

// Says the app is up, for Render's health check. It doesn't touch the database: Render restarts a
// service whose check fails, and a restart wouldn't fix a database outage.
@RestController
public class HealthController {

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }
}
