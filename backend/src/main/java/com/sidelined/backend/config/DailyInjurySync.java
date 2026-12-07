package com.sidelined.backend.config;

import com.sidelined.backend.service.AvailabilitySyncJob;
import com.sidelined.backend.service.InjuryReportSyncJob;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// The daily schedule for the injury jobs: the injury reports first, then every player's
// availability, which reads the reports just stored. Like WeeklyNflverseSync, one schedule for
// both keeps the order.
@Component
public class DailyInjurySync {

    private static final Logger log = LoggerFactory.getLogger(DailyInjurySync.class);

    private final InjuryReportSyncJob injuryReportSyncJob;
    private final AvailabilitySyncJob availabilitySyncJob;

    public DailyInjurySync(InjuryReportSyncJob injuryReportSyncJob, AvailabilitySyncJob availabilitySyncJob) {
        this.injuryReportSyncJob = injuryReportSyncJob;
        this.availabilitySyncJob = availabilitySyncJob;
    }

    // Every day at 2am Central. A failure is logged and that job's data left as it was;
    // tomorrow's run (or an admin's) tries again. Availability still runs if the reports failed,
    // from the reports already stored.
    @Scheduled(cron = "0 0 2 * * *", zone = "America/Chicago")
    public void run() {
        try {
            injuryReportSyncJob.sync();
        } catch (RuntimeException e) {
            log.error("Daily injury report sync failed", e);
        }
        try {
            availabilitySyncJob.sync();
        } catch (RuntimeException e) {
            log.error("Daily availability sync failed", e);
        }
    }
}
