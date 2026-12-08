package com.sidelined.backend.model;

import com.fasterxml.jackson.annotation.JsonValue;

// Where an injury stands now, by the current week's injury report (see InjuryHistory): ACTIVE if
// listed Out or Doubtful, RECOVERING if listed Questionable (or any other game status),
// PLAYING_THROUGH if only on the practice report (no game status: he is expected to play),
// RECOVERED if not listed. Only an ACTIVE injury lets a player go on IR.
public enum InjuryStatus {
    ACTIVE("Active"),
    RECOVERING("Recovering"),
    PLAYING_THROUGH("Playing through"),
    RECOVERED("Recovered");

    private final String label;

    InjuryStatus(String label) {
        this.label = label;
    }

    // The JSON says "Active", not "ACTIVE", so the injury table shows it as is.
    @JsonValue
    public String getLabel() { return label; }
}
