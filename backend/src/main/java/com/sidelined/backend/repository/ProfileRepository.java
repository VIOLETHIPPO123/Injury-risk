package com.sidelined.backend.repository;

import com.sidelined.backend.model.Profile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;

// The profiles table, keyed by Supabase user id.
public interface ProfileRepository extends JpaRepository<Profile, String> {

    // Gives every profile from before activity was tracked a last-active time of `now`, so no one
    // counts as inactive just because the column is new. Returns how many it changed.
    @Transactional
    @Modifying
    @Query("update Profile p set p.lastActiveAt = :now where p.lastActiveAt is null")
    int backfillLastActive(@Param("now") Instant now);
}
