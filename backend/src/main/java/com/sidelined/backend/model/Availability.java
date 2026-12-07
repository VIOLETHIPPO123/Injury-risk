package com.sidelined.backend.model;

// Whether a player can play this week (see AvailabilitySyncJob). IR comes from his roster status;
// QUESTIONABLE, DOUBTFUL and OUT from the current week's injury report; AVAILABLE is everyone else.
public enum Availability {
    AVAILABLE,
    QUESTIONABLE,
    DOUBTFUL,
    OUT,
    IR
}
