package com.sidelined.backend.config;

import com.sidelined.backend.service.AvailabilitySyncJob;
import com.sidelined.backend.service.InjuryReportSyncJob;
import com.sidelined.backend.service.PlayerSyncJob;
import com.sidelined.backend.service.WorkloadSyncJob;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.ApplicationContext;
import org.springframework.scheduling.config.ScheduledTaskHolder;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

// app.scheduling.enabled decides whether Spring registers the @Scheduled jobs. A job that isn't
// registered can never run. SchedulingOffTest checks the whole app.
class SchedulingConfigTest {

    // Both classes with a @Scheduled method, without their database.
    private final ApplicationContextRunner jobs = new ApplicationContextRunner()
        .withUserConfiguration(SchedulingConfig.class)
        .withBean(WeeklyNflverseSync.class, () ->
            new WeeklyNflverseSync(mock(PlayerSyncJob.class), mock(WorkloadSyncJob.class)))
        .withBean(DailyInjurySync.class, () ->
            new DailyInjurySync(mock(InjuryReportSyncJob.class), mock(AvailabilitySyncJob.class)));

    static long scheduledJobs(ApplicationContext context) {
        return context.getBeansOfType(ScheduledTaskHolder.class).values().stream()
            .mapToLong(holder -> holder.getScheduledTasks().size())
            .sum();
    }

    @Test
    void byDefault_bothJobsAreScheduled() {
        jobs.run(context -> assertEquals(2, scheduledJobs(context)));
    }

    @Test
    void schedulingOff_noJobIsScheduled() {
        jobs.withPropertyValues("app.scheduling.enabled=false")
            .run(context -> assertEquals(0, scheduledJobs(context)));
    }

    // Through the real application.properties, which reads the variable set on Render.
    @Test
    void theSchedulingEnabledVariable_setsTheProperty() {
        ApplicationContextRunner withProperties = jobs.withInitializer(new ConfigDataApplicationContextInitializer());

        withProperties.withPropertyValues("SCHEDULING_ENABLED=true")
            .run(context -> assertEquals(2, scheduledJobs(context)));
        withProperties.withPropertyValues("SCHEDULING_ENABLED=false")
            .run(context -> assertEquals(0, scheduledJobs(context)));
    }
}
