package com.sidelined.backend.service;

// One row of nflverse's weekly rosters: a player's team and roster status in one week. The team
// ("LA") is nflverse's code. The status is the NFL's: ACT (active), INA (inactive for the game),
// RES (a reserve list: injured reserve, PUP or non-football injury), DEV (practice squad), CUT ...
public record WeeklyRosterEntry(String gsisId, String team, int week, String status) {

    // Cut or retired: listed, but not on the team that week.
    public boolean isOffATeam() {
        String code = status == null ? "" : status.trim().toUpperCase();
        return code.equals("CUT") || code.equals("RET");
    }

    // On a reserve list, which keeps the player out of games for weeks: IR, PUP or NFI.
    public boolean isOnReserve() {
        return "RES".equalsIgnoreCase(status == null ? null : status.trim());
    }
}
