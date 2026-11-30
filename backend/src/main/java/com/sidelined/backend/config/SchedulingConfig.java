package com.sidelined.backend.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

// Scheduling is what runs the nflverse jobs: weekly (WeeklyNflverseSync) and daily (InjuryReportSyncJob).
// app.scheduling.enabled=false leaves it off, so every @Scheduled method is ignored and the data stays
// as it is. The startup load of empty tables (NflverseDataLoader) and the admin refresh aren't scheduled,
// so they still work.
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "app.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
