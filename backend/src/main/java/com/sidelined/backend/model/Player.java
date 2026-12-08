package com.sidelined.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Objects;

// The snap getters have no field of their own, so Jackson would list them last and swap their
// order. Pinning the order keeps GET /players byte-for-byte what it was before Workload existed.
@JsonPropertyOrder({"id", "name", "team", "position", "snapsLastGame", "snapsLast4Games", "depthRank",
    "availability", "injury"})
@Entity
@Table(name = "players")
public class Player {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // nflverse's player id; the sync job (PlayerSyncJob) matches on it. Optional because team
    // defenses are stored as players and have none. Postgres allows many NULLs in a unique column.
    @Column(name = "gsis_id", unique = true)
    private String gsisId;

    @Column(nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 3)
    private NflTeam team;

    // Stored as plain text ("QB") instead of @Enumerated: Hibernate adds a database check listing
    // today's positions for any enum field, and ddl-auto=update never widens it, so a new
    // position (as DEF once was) would be rejected. In Java it is still a Position.
    @Column(nullable = false, length = 8)
    private String position;

    @Embedded
    private Workload workload;

    // Where the player stands on their team's newest depth chart at their position: 1 is a
    // starter, 2 the first backup. Empty for a player who isn't on it (a team defense, someone
    // cut, or a nickel back, who isn't part of the base defense). Set by PlayerSyncJob.
    @Column(name = "depth_rank")
    private Integer depthRank;

    // Whether he can play this week, and the injury behind it ("Hamstring"), both set by
    // AvailabilitySyncJob. Stored as text like position. Empty until that job first runs, which
    // reads as AVAILABLE.
    @Column(length = 16)
    private String availability;

    @Column(name = "current_injury")
    private String injury;

    // For a player on IR: the week (this season) his current stretch on a reserve list began,
    // and how many weeks of it his team has played so far. Empty for everyone else. Set by
    // AvailabilitySyncJob; the injury history counts these weeks as games missed.
    @Column(name = "reserve_since_week")
    private Integer reserveSinceWeek;

    @Column(name = "reserve_weeks")
    private Integer reserveWeeks;

    // For JPA.
    protected Player() {
    }

    public Player(Long id, String name, NflTeam team, Position position, Workload workload) {
        this(id, null, name, team, position, workload);
    }

    public Player(Long id, String gsisId, String name, NflTeam team, Position position, Workload workload) {
        this.id = id;
        this.gsisId = gsisId;
        this.name = name;
        this.team = team;
        this.position = position.name();
        this.workload = workload;
    }

    // A team's defense as a player: no nflverse id, and no snaps of its own.
    public static Player teamDefense(NflTeam team) {
        return new Player(null, null, team.getDisplayName() + " D/ST", team, Position.DEF, new Workload(0, 0));
    }

    // What the player sync job may change about a player it already has. The id, the nflverse
    // id and the snap counts stay as they are. Returns whether anything changed.
    public boolean updateFromNflverse(String name, NflTeam team, Position position) {
        if (this.name.equals(name) && this.team == team && this.position.equals(position.name())) {
            return false;
        }
        this.name = name;
        this.team = team;
        this.position = position.name();
        return true;
    }

    // Set by the player sync job after each run; null takes the player off the depth chart.
    // Returns whether it changed.
    public boolean updateDepthRank(Integer depthRank) {
        if (Objects.equals(this.depthRank, depthRank)) {
            return false;
        }
        this.depthRank = depthRank;
        return true;
    }

    // Set by the availability job after each run. The injury is only kept for a player who
    // isn't AVAILABLE. Returns whether anything changed.
    public boolean updateAvailability(Availability availability, String injury) {
        return updateAvailability(availability, injury, null);
    }

    // The same, with his stretch on a reserve list, which is only kept for a player on IR.
    public boolean updateAvailability(Availability availability, String injury, InjuryHistory.Reserve reserve) {
        String keptInjury = availability == Availability.AVAILABLE ? null : injury;
        InjuryHistory.Reserve keptReserve = availability == Availability.IR ? reserve : null;
        if (availability.name().equals(this.availability) && Objects.equals(keptInjury, this.injury)
                && Objects.equals(keptReserve, getReserve())) {
            return false;
        }
        this.availability = availability.name();
        this.injury = keptInjury;
        this.reserveSinceWeek = keptReserve == null ? null : keptReserve.sinceWeek();
        this.reserveWeeks = keptReserve == null ? null : keptReserve.weeks();
        return true;
    }

    // Set by the workload sync job after each run. Returns whether anything changed.
    public boolean updateWorkload(Workload workload) {
        if (workload.equals(this.workload)) {
            return false;
        }
        this.workload = workload;
        return true;
    }

    public Long getId()           { return id; }
    @JsonIgnore
    public String getGsisId()     { return gsisId; }
    public String getName()       { return name; }
    public NflTeam getTeam()       { return team; }
    public Position getPosition()     { return Position.valueOf(position); }
    // Read through to the workload so the JSON keeps its flat snapsLastGame/snapsLast4Games fields.
    public int getSnapsLastGame() { return workload.snapsLastGame(); }
    public int getSnapsLast4Games() { return workload.snapsLast4Games(); }
    public Integer getDepthRank()   { return depthRank; }
    public Availability getAvailability() {
        return availability == null ? Availability.AVAILABLE : Availability.valueOf(availability);
    }
    public String getInjury()       { return injury; }
    // His current stretch on a reserve list, or null when he isn't on IR (or it isn't known yet).
    @JsonIgnore
    public InjuryHistory.Reserve getReserve() {
        return reserveSinceWeek == null || reserveWeeks == null
            ? null : new InjuryHistory.Reserve(reserveSinceWeek, reserveWeeks);
    }
}
