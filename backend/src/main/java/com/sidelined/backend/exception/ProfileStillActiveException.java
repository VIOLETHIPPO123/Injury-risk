package com.sidelined.backend.exception;

// The admin tried to delete the roster of a user who has been active within the threshold.
public class ProfileStillActiveException extends RosterConflictException {
    public ProfileStillActiveException(String profileId, int days) {
        super("User " + profileId + " has been active in the last " + days + " days");
    }
}
