package com.sidelined.backend.controller;

import com.sidelined.backend.config.ActivityTracker;
import com.sidelined.backend.model.AdminAuditLog;
import com.sidelined.backend.model.NflTeam;
import com.sidelined.backend.model.Player;
import com.sidelined.backend.model.Position;
import com.sidelined.backend.model.Profile;
import com.sidelined.backend.model.Role;
import com.sidelined.backend.model.RosterEntry;
import com.sidelined.backend.model.RosterSettings;
import com.sidelined.backend.model.Workload;
import com.sidelined.backend.repository.AdminAuditLogRepository;
import com.sidelined.backend.repository.JpaPlayerRepository;
import com.sidelined.backend.repository.JpaRosterEntryRepository;
import com.sidelined.backend.repository.JpaRosterSettingsRepository;
import com.sidelined.backend.repository.ProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// The admin's cleanup of inactive rosters over real HTTP: the whole app, the real security filters
// and the H2 database. The clock is fixed, so "inactive for 60 days" is exact.
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminRosterCleanupTest {

    private static final Instant NOW = Instant.parse("2026-12-06T18:00:00Z");

    @Autowired private MockMvc mvc;
    @Autowired private ProfileRepository profileRepository;
    @Autowired private JpaPlayerRepository playerRepository;
    @Autowired private JpaRosterEntryRepository rosterEntryRepository;
    @Autowired private JpaRosterSettingsRepository rosterSettingsRepository;
    @Autowired private ActivityTracker activityTracker;
    @MockitoSpyBean private AdminAuditLogRepository auditLogRepository;

    @MockitoBean private Clock clock;
    @MockitoBean private JwtDecoder jwtDecoder;

    private Player player;

    @BeforeEach
    void fixedClock() {
        when(clock.instant()).thenReturn(NOW);
        player = playerRepository.save(new Player(null, "Cleanup Test", NflTeam.ARI, Position.QB, new Workload(0, 0)));
    }

    private static RequestPostProcessor tokenFor(String userId) {
        return jwt().jwt(token -> token.subject(userId));
    }

    private String admin() {
        String id = UUID.randomUUID().toString();
        profileRepository.save(new Profile(id, Role.ADMIN));
        return id;
    }

    // A user last seen `daysAgo` days ago with `entries` players on their roster and a chosen format.
    private String user(int daysAgo, int entries) {
        String id = UUID.randomUUID().toString();
        Profile profile = new Profile(id, Role.USER);
        ReflectionTestUtils.setField(profile, "lastActiveAt", NOW.minus(Duration.ofDays(daysAgo)));
        profileRepository.save(profile);
        for (int i = 0; i < entries; i++) {
            rosterEntryRepository.save(RosterEntry.onRosterOf(profile, player, RosterEntry.BENCH, "note " + i));
        }
        rosterSettingsRepository.save(new RosterSettings(profile, "yahoo-standard"));
        return id;
    }

    // ---------- DELETE /admin/rosters/{profileId}: every status ----------

    @Test
    void delete_withoutAToken_is401() throws Exception {
        String user = user(90, 2);

        mvc.perform(delete("/admin/rosters/" + user)).andExpect(status().isUnauthorized());

        assertEquals(2, rosterEntryRepository.findByProfileId(user).size());
    }

    @Test
    void delete_byANonAdmin_is403_andDeletesNothing() throws Exception {
        String user = user(90, 2);
        String other = user(0, 0);

        mvc.perform(delete("/admin/rosters/" + user).with(tokenFor(other)))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.error").value("Admins only"));

        assertEquals(2, rosterEntryRepository.findByProfileId(user).size());
    }

    @Test
    void delete_ofAnUnknownUser_is404() throws Exception {
        mvc.perform(delete("/admin/rosters/no-such-user").with(tokenFor(admin())))
            .andExpect(status().isNotFound());
    }

    @Test
    void delete_ofAUserActiveWithinTheThreshold_is409_andDeletesNothing() throws Exception {
        String user = user(59, 2);

        mvc.perform(delete("/admin/rosters/" + user).with(tokenFor(admin())))
            .andExpect(status().isConflict());
        // A shorter threshold makes the same user inactive.
        assertEquals(2, rosterEntryRepository.findByProfileId(user).size());
        mvc.perform(delete("/admin/rosters/" + user).param("days", "30").with(tokenFor(admin())))
            .andExpect(status().isOk());
    }

    @Test
    void delete_withAThresholdBelow1Day_is400() throws Exception {
        mvc.perform(delete("/admin/rosters/" + user(90, 1)).param("days", "0").with(tokenFor(admin())))
            .andExpect(status().isBadRequest());
    }

    @Test
    void delete_removesTheEntriesAndSettings_andWritesOneAuditRow() throws Exception {
        String user = user(61, 3);
        String admin = admin();

        mvc.perform(delete("/admin/rosters/" + user).with(tokenFor(admin)))
            .andExpect(status().isOk())
            .andExpect(content().json("{\"profileId\":\"" + user + "\",\"entriesDeleted\":3}", true));

        assertTrue(rosterEntryRepository.findByProfileId(user).isEmpty());
        assertTrue(rosterSettingsRepository.findByProfileId(user).isEmpty());
        List<AdminAuditLog> log = auditLogRepository.findByProfileId(user);
        assertEquals(1, log.size());
        assertEquals(admin, log.get(0).getAdminId());
        assertEquals(AdminAuditLog.DELETE_ROSTER, log.get(0).getAction());
        assertEquals(3, log.get(0).getEntriesDeleted());
        assertEquals(NOW, log.get(0).getCreatedAt());
        // The user stays, so they can come back.
        assertTrue(profileRepository.existsById(user));
    }

    @Test
    void delete_isOneTransaction_soAFailedAuditRowDeletesNothing() throws Exception {
        String user = user(90, 2);
        doThrow(new IllegalStateException("audit log down")).when(auditLogRepository).save(any());

        assertThrows(Exception.class, () -> mvc.perform(delete("/admin/rosters/" + user).with(tokenFor(admin()))));

        reset(auditLogRepository);
        assertEquals(2, rosterEntryRepository.findByProfileId(user).size());
        assertTrue(rosterSettingsRepository.findByProfileId(user).isPresent());
        assertTrue(auditLogRepository.findByProfileId(user).isEmpty());
    }

    @Test
    void aUserWhoseRosterWasDeleted_startsOverEmpty_whenTheySignInAgain() throws Exception {
        String user = user(90, 2);
        mvc.perform(delete("/admin/rosters/" + user).with(tokenFor(admin()))).andExpect(status().isOk());

        mvc.perform(get("/roster").with(tokenFor(user)))
            .andExpect(status().isOk())
            .andExpect(content().json("[]", true));
        mvc.perform(get("/roster/settings").with(tokenFor(user)))
            .andExpect(content().json("{\"formatId\":\"espn-standard\"}", true));
    }

    // ---------- GET /admin/rosters/inactive ----------

    @Test
    void inactiveList_hasTheUsersAwayLongerThanTheThreshold_withRosterSizeAndFormat() throws Exception {
        String away = user(120, 2);
        String recent = user(10, 1);
        String admin = admin();

        mvc.perform(get("/admin/rosters/inactive").param("days", "60").with(tokenFor(admin)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.profileId == '" + away + "')].rosterSize").value(2))
            .andExpect(jsonPath("$[?(@.profileId == '" + away + "')].formatId").value("yahoo-standard"))
            .andExpect(jsonPath("$[?(@.profileId == '" + away + "')].lastActiveAt").value("2026-08-08T18:00:00Z"))
            .andExpect(jsonPath("$[?(@.profileId == '" + recent + "')]").isEmpty());
    }

    @Test
    void inactiveList_byANonAdmin_is403_andWithoutAToken_is401() throws Exception {
        mvc.perform(get("/admin/rosters/inactive").with(tokenFor(user(0, 0)))).andExpect(status().isForbidden());
        mvc.perform(get("/admin/rosters/inactive")).andExpect(status().isUnauthorized());
    }

    // ---------- Activity ----------

    @Test
    void lastActiveAt_movesOnAtMostOnceADay() throws Exception {
        String user = user(5, 0);

        // A request now records it.
        mvc.perform(get("/roster").with(tokenFor(user)));
        assertEquals(NOW, profileRepository.findById(user).orElseThrow().getLastActiveAt());

        // More requests the same day change nothing.
        when(clock.instant()).thenReturn(NOW.plus(Duration.ofHours(23)));
        mvc.perform(get("/roster").with(tokenFor(user)));
        mvc.perform(get("/me").with(tokenFor(user)));
        assertEquals(NOW, profileRepository.findById(user).orElseThrow().getLastActiveAt());

        // A day later it moves on.
        when(clock.instant()).thenReturn(NOW.plus(Duration.ofHours(25)));
        mvc.perform(get("/roster").with(tokenFor(user)));
        assertEquals(NOW.plus(Duration.ofHours(25)), profileRepository.findById(user).orElseThrow().getLastActiveAt());
    }

    @Test
    void aRequestWithNoToken_recordsNoActivity() throws Exception {
        long before = profileRepository.count();

        mvc.perform(get("/players")).andExpect(status().isOk());

        assertEquals(before, profileRepository.count());
    }

    @Test
    void atStartup_profilesFromBeforeActivityTracking_countAsActiveNow() {
        String old = UUID.randomUUID().toString();
        profileRepository.save(new Profile(old, Role.USER));

        activityTracker.run(null);

        assertEquals(NOW, profileRepository.findById(old).orElseThrow().getLastActiveAt());
    }
}
