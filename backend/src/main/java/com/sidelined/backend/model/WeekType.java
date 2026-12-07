package com.sidelined.backend.model;

// What a week of a player's season was, on the workload chart.
public enum WeekType {
    // He played: snaps recorded.
    PLAYED,
    // His team played without him: 0 snaps, and it counts toward his ACWR.
    MISSED,
    // His team didn't play: no snaps, and it doesn't count.
    BYE
}
