package com.sidelined.backend.model;

import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;

// One week of a player's season, as GET /players/{id}/workload sends it. snaps is null for a bye.
public record WorkloadWeek(Long playerId, int week, Integer snaps, WeekType type) {

    // Every week from the player's first game to his latest, oldest first: his stored games
    // (one with 0 snaps is one he missed) and a bye for each week in between with none.
    public static List<WorkloadWeek> of(Long playerId, List<WorkloadEntry> games) {
        TreeMap<Integer, Integer> snapsByWeek = new TreeMap<>();
        games.forEach(game -> snapsByWeek.put(game.getWeek(), game.getSnaps()));
        List<WorkloadWeek> weeks = new ArrayList<>();
        if (snapsByWeek.isEmpty()) {
            return weeks;
        }
        for (int week = snapsByWeek.firstKey(); week <= snapsByWeek.lastKey(); week++) {
            Integer snaps = snapsByWeek.get(week);
            WeekType type = snaps == null ? WeekType.BYE : snaps == 0 ? WeekType.MISSED : WeekType.PLAYED;
            weeks.add(new WorkloadWeek(playerId, week, snaps, type));
        }
        return weeks;
    }
}
