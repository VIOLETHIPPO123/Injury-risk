package com.sidelined.backend.service;

// One row of nflverse's depth chart, as nflverse writes it: the team ("LA") and position
// ("LDE") are theirs, not yet an NflTeam or Position. A player can have several rows, e.g. WR
// and KR.
//
// The rank counts within a slot, the place in the formation. Most positions have one slot,
// but WR has three, and nflverse ranks its receivers across all three: rank 1 is the starter
// in the first slot, rank 2 in the second, rank 3 in the third, rank 4 the first slot's backup.
// PlayerSyncJob turns that into each player's rank in their own slot.
public record DepthChartEntry(String gsisId, String team, String position, String slot, int rank) {

    // A position with one slot, named after the position.
    public DepthChartEntry(String gsisId, String team, String position, int rank) {
        this(gsisId, team, position, position, rank);
    }
}
