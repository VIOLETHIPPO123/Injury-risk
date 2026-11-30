package com.sidelined.backend.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.*;

// The whole app with the switch off, so a job or an @EnableScheduling added anywhere is caught.
@SpringBootTest(properties = "app.scheduling.enabled=false")
@ActiveProfiles("test")
class SchedulingOffTest {

    @Autowired private ApplicationContext context;

    @Test
    void noJobIsScheduled() {
        assertEquals(0, SchedulingConfigTest.scheduledJobs(context));
    }
}
