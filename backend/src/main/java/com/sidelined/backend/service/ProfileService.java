package com.sidelined.backend.service;

import com.sidelined.backend.exception.NotAdminException;
import com.sidelined.backend.model.Profile;
import com.sidelined.backend.model.Role;
import com.sidelined.backend.repository.ProfileRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import java.time.Clock;

@Service
public class ProfileService {

    private final ProfileRepository profileRepository;
    private final Clock clock;

    @Autowired
    public ProfileService(ProfileRepository profileRepository, Clock clock) {
        this.profileRepository = profileRepository;
        this.clock = clock;
    }

    public ProfileService(ProfileRepository profileRepository) {
        this(profileRepository, Clock.systemUTC());
    }

    // A signed-in request (ActivityTracker): moves the user's last-active time on, at most once a
    // day. A user with no profile yet gets one first, as /me would.
    public void recordActivity(String userId) {
        Profile profile = getOrCreate(userId);
        if (profile.recordActivity(clock.instant())) {
            profileRepository.save(profile);
        }
    }

    // The user's profile, created as USER on their first request.
    public Profile getOrCreate(String userId) {
        return profileRepository.findById(userId).orElseGet(() -> create(userId));
    }

    // The shared admin check: throws (403 via ApiExceptionHandler) unless the user is an ADMIN.
    // A user with no profile yet is not an admin, and no profile is created here.
    public void requireAdmin(String userId) {
        boolean admin = profileRepository.findById(userId)
            .map(profile -> profile.getRole() == Role.ADMIN)
            .orElse(false);
        if (!admin) {
            throw new NotAdminException();
        }
    }

    // Two first requests at once can both try to insert; the loser reads the winner's row.
    private Profile create(String userId) {
        try {
            return profileRepository.save(new Profile(userId));
        } catch (DataIntegrityViolationException e) {
            return profileRepository.findById(userId).orElseThrow(() -> e);
        }
    }
}
