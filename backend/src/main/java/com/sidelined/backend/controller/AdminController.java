package com.sidelined.backend.controller;

import com.sidelined.backend.service.AvailabilitySyncJob;
import com.sidelined.backend.service.InjuryReportSyncJob;
import com.sidelined.backend.service.PlayerSyncJob;
import com.sidelined.backend.service.RosterCleanupService;
import com.sidelined.backend.service.ProfileService;
import com.sidelined.backend.service.WorkloadSyncJob;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;

// Endpoints only an ADMIN may call. SecurityConfig turns away a request with no token (401);
// each method here then checks the role itself (403), so hiding a button in the frontend is
// never what keeps a non-admin out.
@RestController
@RequestMapping("/admin")
public class AdminController {

    // POST /admin/players/refresh's body: what each job did.
    public record RefreshResponse(PlayerSyncJob.Result players, WorkloadSyncJob.Result workloads,
                                  InjuryReportSyncJob.Result injuries, AvailabilitySyncJob.Result availability) {
    }

    private final ProfileService profileService;
    private final PlayerSyncJob playerSyncJob;
    private final WorkloadSyncJob workloadSyncJob;
    private final InjuryReportSyncJob injuryReportSyncJob;
    private final AvailabilitySyncJob availabilitySyncJob;
    private final RosterCleanupService rosterCleanupService;

    public AdminController(ProfileService profileService, PlayerSyncJob playerSyncJob,
                           WorkloadSyncJob workloadSyncJob, InjuryReportSyncJob injuryReportSyncJob,
                           AvailabilitySyncJob availabilitySyncJob, RosterCleanupService rosterCleanupService) {
        this.profileService = profileService;
        this.playerSyncJob = playerSyncJob;
        this.workloadSyncJob = workloadSyncJob;
        this.injuryReportSyncJob = injuryReportSyncJob;
        this.availabilitySyncJob = availabilitySyncJob;
        this.rosterCleanupService = rosterCleanupService;
    }

    // How long without a signed-in request makes a user inactive, unless the admin says otherwise.
    static final String DEFAULT_DAYS = "60";

    // Rosters of users inactive for more than `days` days, longest inactive first:
    // [{ profileId, lastActiveAt, rosterSize, formatId }].
    @GetMapping("/rosters/inactive")
    public List<RosterCleanupService.InactiveRoster> inactiveRosters(
            @AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = DEFAULT_DAYS) int days) {
        profileService.requireAdmin(jwt.getSubject());
        return rosterCleanupService.inactive(days);
    }

    // Deletes one inactive user's roster entries and format choice, and logs it. 404 for an
    // unknown user; 409 if they've been active in the last `days` days. Their Supabase account
    // and their profile are left alone, so they start over with an empty roster if they return.
    @DeleteMapping("/rosters/{profileId}")
    public RosterCleanupService.Deletion deleteRoster(@AuthenticationPrincipal Jwt jwt, @PathVariable String profileId,
                                                      @RequestParam(defaultValue = DEFAULT_DAYS) int days) {
        profileService.requireAdmin(jwt.getSubject());
        return rosterCleanupService.deleteRoster(jwt.getSubject(), profileId, days);
    }

    // Runs every nflverse job now, in the order they depend on each other: players first (snaps
    // and reports can only be stored for players that exist), then snap counts, injury reports,
    // and last availability, which reads the reports. It answers when all have finished, which
    // takes a while. If nflverse can't be reached it is a 502 (via ApiExceptionHandler).
    @PostMapping("/players/refresh")
    public RefreshResponse refreshPlayers(@AuthenticationPrincipal Jwt jwt) {
        profileService.requireAdmin(jwt.getSubject());
        PlayerSyncJob.Result players = playerSyncJob.sync();
        WorkloadSyncJob.Result workloads = workloadSyncJob.sync();
        InjuryReportSyncJob.Result injuries = injuryReportSyncJob.sync();
        AvailabilitySyncJob.Result availability = availabilitySyncJob.sync();
        return new RefreshResponse(players, workloads, injuries, availability);
    }
}
