package com.sidelined.backend.model;

import org.junit.jupiter.api.Test;
import java.time.Duration;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class ProfileActivityTest {

    private static final Instant T = Instant.parse("2026-12-01T12:00:00Z");

    @Test
    void firstActivity_isRecorded() {
        Profile profile = new Profile("u");

        assertTrue(profile.recordActivity(T));
        assertEquals(T, profile.getLastActiveAt());
    }

    @Test
    void activityWithinADay_changesNothing_andADayLater_isRecorded() {
        Profile profile = new Profile("u");
        profile.recordActivity(T);

        assertFalse(profile.recordActivity(T.plus(Duration.ofHours(23).plusMinutes(59))));
        assertEquals(T, profile.getLastActiveAt());
        assertTrue(profile.recordActivity(T.plus(Duration.ofDays(1))));
        assertEquals(T.plus(Duration.ofDays(1)), profile.getLastActiveAt());
    }
}
