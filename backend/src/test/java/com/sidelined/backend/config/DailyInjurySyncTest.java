package com.sidelined.backend.config;

import com.sidelined.backend.exception.NflverseUnavailableException;
import com.sidelined.backend.service.AvailabilitySyncJob;
import com.sidelined.backend.service.InjuryReportSyncJob;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.scheduling.annotation.Scheduled;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DailyInjurySyncTest {

    private final InjuryReportSyncJob injuryReportSyncJob = mock(InjuryReportSyncJob.class);
    private final AvailabilitySyncJob availabilitySyncJob = mock(AvailabilitySyncJob.class);
    private final DailyInjurySync daily = new DailyInjurySync(injuryReportSyncJob, availabilitySyncJob);

    @Test
    void run_syncsTheReportsFirst_thenAvailability() {
        daily.run();

        InOrder order = inOrder(injuryReportSyncJob, availabilitySyncJob);
        order.verify(injuryReportSyncJob).sync();
        order.verify(availabilitySyncJob).sync();
    }

    @Test
    void reportSyncFails_availabilityStillRuns_andNothingEscapesTheScheduler() {
        when(injuryReportSyncJob.sync()).thenThrow(new NflverseUnavailableException("down"));
        when(availabilitySyncJob.sync()).thenThrow(new NflverseUnavailableException("down"));

        assertDoesNotThrow(daily::run);

        verify(availabilitySyncJob).sync();
    }

    @Test
    void runsEveryDayAt2amCentral() throws NoSuchMethodException {
        Scheduled schedule = DailyInjurySync.class.getMethod("run").getAnnotation(Scheduled.class);

        assertEquals("0 0 2 * * *", schedule.cron());
        assertEquals("America/Chicago", schedule.zone());
    }
}
