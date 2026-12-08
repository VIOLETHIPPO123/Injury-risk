package com.sidelined.backend.config;

import com.sidelined.backend.model.Availability;
import com.sidelined.backend.repository.InjuryReportRepository;
import com.sidelined.backend.repository.JpaPlayerRepository;
import com.sidelined.backend.repository.JpaWorkloadRepository;
import com.sidelined.backend.service.AvailabilitySyncJob;
import com.sidelined.backend.service.InjuryReportSyncJob;
import com.sidelined.backend.service.PlayerSyncJob;
import com.sidelined.backend.service.WorkloadSyncJob;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

// At startup, fills the players, workload_entries and injury_reports tables from nflverse, in
// that order and each only if it is empty, so a new database doesn't wait for the scheduled
// jobs. A table that has rows is left to its job. Players go first: snaps and injury reports
// can only be stored for players that exist. It also runs a job once to fill a column added
// since the table was filled: the player sync if no player has a depth chart rank yet, and the
// availability job if no player has an availability yet. Turned off in tests
// (nflverse.sync-on-startup=false), which must not download anything.
@Component
@ConditionalOnProperty(name = "nflverse.sync-on-startup", havingValue = "true", matchIfMissing = true)
public class NflverseDataLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(NflverseDataLoader.class);

    private final JpaPlayerRepository playerRepository;
    private final JpaWorkloadRepository workloadRepository;
    private final PlayerSyncJob playerSyncJob;
    private final WorkloadSyncJob workloadSyncJob;
    private final InjuryReportRepository injuryReportRepository;
    private final InjuryReportSyncJob injuryReportSyncJob;
    private final AvailabilitySyncJob availabilitySyncJob;

    public NflverseDataLoader(JpaPlayerRepository playerRepository, JpaWorkloadRepository workloadRepository,
                              PlayerSyncJob playerSyncJob, WorkloadSyncJob workloadSyncJob,
                              InjuryReportRepository injuryReportRepository, InjuryReportSyncJob injuryReportSyncJob,
                              AvailabilitySyncJob availabilitySyncJob) {
        this.playerRepository = playerRepository;
        this.workloadRepository = workloadRepository;
        this.playerSyncJob = playerSyncJob;
        this.workloadSyncJob = workloadSyncJob;
        this.injuryReportRepository = injuryReportRepository;
        this.injuryReportSyncJob = injuryReportSyncJob;
        this.availabilitySyncJob = availabilitySyncJob;
    }

    // nflverse being down must not stop the app from starting.
    @Override
    public void run(ApplicationArguments args) {
        if (playerRepository.count() == 0 || !playerRepository.existsByDepthRankIsNotNull()) {
            try {
                playerSyncJob.sync();
            } catch (RuntimeException e) {
                log.error("Couldn't load players from nflverse at startup; the table is still empty", e);
            }
        }
        if (workloadRepository.count() == 0) {
            try {
                workloadSyncJob.sync();
            } catch (RuntimeException e) {
                log.error("Couldn't load snap counts from nflverse at startup; the table is still empty", e);
            }
        }
        if (injuryReportRepository.count() == 0) {
            try {
                injuryReportSyncJob.sync();
            } catch (RuntimeException e) {
                log.error("Couldn't load injury reports from nflverse at startup; the table is still empty", e);
            }
        }
        if (!playerRepository.existsByAvailabilityIsNotNull()
                || playerRepository.existsByAvailabilityAndReserveSinceWeekIsNull(Availability.IR.name())) {
            try {
                availabilitySyncJob.sync();
            } catch (RuntimeException e) {
                log.error("Couldn't set player availability at startup; everyone shows as available", e);
            }
        }
    }
}
