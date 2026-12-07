package com.sidelined.backend.service;

import com.sidelined.backend.model.Availability;
import com.sidelined.backend.model.InjuryHistory;
import com.sidelined.backend.model.InjuryReport;
import com.sidelined.backend.model.Player;
import com.sidelined.backend.model.Position;
import com.sidelined.backend.repository.InjuryReportRepository;
import com.sidelined.backend.repository.JpaPlayerRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

// Sets every player's availability (see Availability) and the injury behind it:
//  - IR: his status in the newest week of nflverse's weekly rosters is a reserve list (RES:
//    injured reserve, PUP or non-football injury). Players on reserve drop off the weekly injury
//    report, so the roster is the source of truth for them. The injury shown is his latest
//    reported one this season.
//  - OUT, DOUBTFUL, QUESTIONABLE: his game status on the current week's injury report (the latest
//    week stored). A rest day or personal matter ("Not injury related") doesn't count.
//  - AVAILABLE: everyone else, including a player who has just come off IR.
// Runs after the injury report sync: daily (DailyInjurySync), and in an admin's refresh.
@Service
public class AvailabilitySyncJob {

    private static final Logger log = LoggerFactory.getLogger(AvailabilitySyncJob.class);

    // What one run did: how many players changed, and how many are now in each group.
    public record Result(int updated, int injuredReserve, int out, int doubtful, int questionable) {
    }

    private final NflverseClient nflverse;
    private final JpaPlayerRepository playerRepository;
    private final InjuryReportRepository injuryReportRepository;

    public AvailabilitySyncJob(NflverseClient nflverse, JpaPlayerRepository playerRepository,
                               InjuryReportRepository injuryReportRepository) {
        this.nflverse = nflverse;
        this.playerRepository = playerRepository;
        this.injuryReportRepository = injuryReportRepository;
    }

    // One run at a time. Throws NflverseUnavailableException, changing nothing, if the rosters
    // can't be downloaded.
    public synchronized Result sync() {
        Set<String> onReserve = onReserve(nflverse.latestWeeklyRosters());

        Optional<InjuryReport> latest = injuryReportRepository.findFirstByOrderBySeasonDescWeekDesc();
        // Each player's current-week report row, and his latest injury this season.
        Map<Long, InjuryReport> currentReport = new HashMap<>();
        Map<Long, InjuryReport> latestInjury = new HashMap<>();
        latest.ifPresent(current -> {
            List<InjuryReport> season = new ArrayList<>(injuryReportRepository.findBySeason(current.getSeason()));
            season.sort(Comparator.comparingInt(InjuryReport::getWeek));
            for (InjuryReport report : season) {
                if (!InjuryHistory.isInjury(report)) {
                    continue;
                }
                Long playerId = report.getPlayer().getId();
                latestInjury.put(playerId, report);
                if (report.getWeek() == current.getWeek()) {
                    currentReport.put(playerId, report);
                }
            }
        });

        List<Player> changed = new ArrayList<>();
        Map<Availability, Integer> counts = new HashMap<>();
        for (Player player : playerRepository.findAll()) {
            if (player.getPosition() == Position.DEF) {
                continue;
            }
            Availability availability;
            InjuryReport source;
            if (player.getGsisId() != null && onReserve.contains(player.getGsisId())) {
                availability = Availability.IR;
                source = latestInjury.get(player.getId());
            } else {
                source = currentReport.get(player.getId());
                availability = source == null ? Availability.AVAILABLE : fromGameStatus(source.getGameStatus());
            }
            counts.merge(availability, 1, Integer::sum);
            if (player.updateAvailability(availability, source == null ? null : source.getPrimaryInjury())) {
                changed.add(player);
            }
        }
        playerRepository.saveAll(changed);

        Result result = new Result(changed.size(), counts.getOrDefault(Availability.IR, 0),
            counts.getOrDefault(Availability.OUT, 0), counts.getOrDefault(Availability.DOUBTFUL, 0),
            counts.getOrDefault(Availability.QUESTIONABLE, 0));
        log.info("Availability sync done: {}", result);
        return result;
    }

    // The players (by gsis_id) on a reserve list in the newest week of the rosters.
    static Set<String> onReserve(List<WeeklyRosterEntry> rosters) {
        int newest = rosters.stream().mapToInt(WeeklyRosterEntry::week).max().orElse(0);
        Set<String> reserve = new HashSet<>();
        for (WeeklyRosterEntry entry : rosters) {
            if (entry.week() == newest && entry.isOnReserve() && !entry.gsisId().isBlank()) {
                reserve.add(entry.gsisId());
            }
        }
        return reserve;
    }

    // The report's game status as an availability. Anything else (no game status: only on the
    // practice report) leaves him AVAILABLE.
    static Availability fromGameStatus(String gameStatus) {
        if (gameStatus == null) {
            return Availability.AVAILABLE;
        }
        return switch (gameStatus.trim().toLowerCase(Locale.ROOT)) {
            case "out" -> Availability.OUT;
            case "doubtful" -> Availability.DOUBTFUL;
            case "questionable" -> Availability.QUESTIONABLE;
            default -> Availability.AVAILABLE;
        };
    }
}
