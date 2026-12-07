package com.sidelined.backend.config;

import com.sidelined.backend.service.ProfileService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import com.sidelined.backend.repository.ProfileRepository;
import java.time.Clock;

// Keeps each user's last-active time (Profile.lastActiveAt), which the admin's cleanup of
// inactive rosters goes by. Every request made with a valid token counts; Profile limits the
// writes to one a day per user. At startup, profiles from before this existed are given the
// current time, so they count as active until they've really been away.
@Configuration
public class ActivityTracker implements WebMvcConfigurer, HandlerInterceptor, ApplicationRunner {

    private final ProfileService profileService;
    private final ProfileRepository profileRepository;
    private final Clock clock;

    public ActivityTracker(ProfileService profileService, ProfileRepository profileRepository, Clock clock) {
        this.profileService = profileService;
        this.profileRepository = profileRepository;
        this.clock = clock;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof Jwt jwt) {
            profileService.recordActivity(jwt.getSubject());
        }
        return true;
    }

    @Override
    public void run(ApplicationArguments args) {
        profileRepository.backfillLastActive(clock.instant());
    }
}
