package com.sidelined.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;

// The app's own record of a Supabase user: Supabase knows how to sign them in, this knows their role.
@Entity
@Table(name = "profiles")
public class Profile {

    // The Supabase user's id: the "sub" claim of their token. Not generated here.
    @Id
    private String id;

    // @Enumerated adds a database check allowing only USER and ADMIN, so a typo made while
    // promoting someone in the Table Editor is rejected there instead of breaking their requests.
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Role role = Role.USER;

    // When the user last made a signed-in request, to the day: it is only moved on once a day
    // (recordActivity). Empty for a profile from before it existed, until the startup backfill.
    @Column(name = "last_active_at")
    private Instant lastActiveAt;

    // For JPA.
    protected Profile() {
    }

    public Profile(String id) {
        this.id = id;
    }

    public Profile(String id, Role role) {
        this.id = id;
        this.role = role;
    }

    // How long a recorded visit counts for: a later request moves lastActiveAt on only after this.
    public static final Duration ACTIVITY_RESOLUTION = Duration.ofDays(1);

    // Records a signed-in request at `now`, unless one was recorded less than a day before.
    // Returns whether lastActiveAt changed, so the caller saves only then.
    public boolean recordActivity(Instant now) {
        if (lastActiveAt != null && lastActiveAt.plus(ACTIVITY_RESOLUTION).isAfter(now)) {
            return false;
        }
        lastActiveAt = now;
        return true;
    }

    public String getId() { return id; }
    public Role getRole() { return role; }
    public Instant getLastActiveAt() { return lastActiveAt; }
}
