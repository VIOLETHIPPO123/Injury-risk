package com.sidelined.backend.exception;

public class ProfileNotFoundException extends RuntimeException {
    public ProfileNotFoundException(String profileId) {
        super("No user with id " + profileId);
    }
}
