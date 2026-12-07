package com.sidelined.backend.service;

import com.sidelined.backend.exception.InvalidThresholdException;
import com.sidelined.backend.exception.ProfileNotFoundException;
import com.sidelined.backend.exception.ProfileStillActiveException;
import com.sidelined.backend.model.AdminAuditLog;
import com.sidelined.backend.model.Profile;
import com.sidelined.backend.model.RosterSettings;
import com.sidelined.backend.model.StandardRosterFormats;
import com.sidelined.backend.repository.AdminAuditLogRepository;
import com.sidelined.backend.repository.JpaRosterEntryRepository;
import com.sidelined.backend.repository.JpaRosterSettingsRepository;
import com.sidelined.backend.repository.ProfileRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

// The admin's cleanup of rosters nobody uses any more. A user counts as inactive when their
// last signed-in request (Profile.lastActiveAt) is more than `days` days ago. Deleting a roster
// removes its entries and the format choice, never the user's Supabase sign-in account (that
// would need Supabase's service-role key, which stays out of the app) or their profile.
@Service
public class RosterCleanupService {

    // One row of the admin's list. formatId is the user's chosen format, or the default.
    public record InactiveRoster(String profileId, Instant lastActiveAt, int rosterSize, String formatId) {
    }

    // What a deletion removed.
    public record Deletion(String profileId, int entriesDeleted) {
    }

    private final ProfileRepository profileRepository;
    private final JpaRosterEntryRepository rosterEntryRepository;
    private final JpaRosterSettingsRepository rosterSettingsRepository;
    private final AdminAuditLogRepository auditLogRepository;
    private final Clock clock;

    public RosterCleanupService(ProfileRepository profileRepository, JpaRosterEntryRepository rosterEntryRepository,
                                JpaRosterSettingsRepository rosterSettingsRepository,
                                AdminAuditLogRepository auditLogRepository, Clock clock) {
        this.profileRepository = profileRepository;
        this.rosterEntryRepository = rosterEntryRepository;
        this.rosterSettingsRepository = rosterSettingsRepository;
        this.auditLogRepository = auditLogRepository;
        this.clock = clock;
    }

    // Users inactive for more than `days` days who have a roster (entries or a chosen format),
    // longest inactive first.
    @Transactional(readOnly = true)
    public List<InactiveRoster> inactive(int days) {
        Instant cutoff = cutoff(days);
        Map<String, Long> sizes = rosterEntryRepository.findAll().stream()
            .collect(Collectors.groupingBy(entry -> entry.getProfile().getId(), Collectors.counting()));
        Map<String, String> formats = new HashMap<>();
        for (RosterSettings settings : rosterSettingsRepository.findAll()) {
            formats.put(settings.profile().getId(), settings.formatId());
        }
        return profileRepository.findAll().stream()
            .filter(profile -> isInactive(profile, cutoff))
            .filter(profile -> sizes.containsKey(profile.getId()) || formats.containsKey(profile.getId()))
            .sorted(Comparator.comparing(Profile::getLastActiveAt, Comparator.nullsFirst(Comparator.naturalOrder())))
            .map(profile -> new InactiveRoster(profile.getId(), profile.getLastActiveAt(),
                sizes.getOrDefault(profile.getId(), 0L).intValue(),
                formats.getOrDefault(profile.getId(), StandardRosterFormats.ESPN_STANDARD)))
            .toList();
    }

    // Deletes the user's roster entries and settings and writes one audit row, all in one
    // transaction: if any part fails, nothing is deleted. 404 for an unknown user, 409 for one
    // active within `days` days (via ApiExceptionHandler).
    @Transactional
    public Deletion deleteRoster(String adminId, String profileId, int days) {
        Profile profile = profileRepository.findById(profileId)
            .orElseThrow(() -> new ProfileNotFoundException(profileId));
        if (!isInactive(profile, cutoff(days))) {
            throw new ProfileStillActiveException(profileId, days);
        }
        int entries = (int) rosterEntryRepository.deleteByProfileId(profileId);
        rosterSettingsRepository.deleteByProfileId(profileId);
        auditLogRepository.save(new AdminAuditLog(adminId, profileId, AdminAuditLog.DELETE_ROSTER, entries,
            clock.instant()));
        return new Deletion(profileId, entries);
    }

    private Instant cutoff(int days) {
        if (days < 1) {
            throw new InvalidThresholdException(days);
        }
        return clock.instant().minus(Duration.ofDays(days));
    }

    // A profile never seen since tracking began counts as inactive (the startup backfill means
    // that only happens to profiles made outside the app).
    private static boolean isInactive(Profile profile, Instant cutoff) {
        return profile.getLastActiveAt() == null || profile.getLastActiveAt().isBefore(cutoff);
    }
}
