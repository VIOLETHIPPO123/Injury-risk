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
import java.util.TreeMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

// Sets every player's availability (see Availability) and the injury behind it:
//  - IR: his status in his newest week of nflverse's weekly rosters is a reserve list (RES:
//    injured reserve, PUP or non-football injury). Players on reserve drop off the weekly injury
//    report, so the roster is the source of truth for them. A team on a bye has no roster that
//    week, so his newest week may be the one before the newest in the file. The injury shown is
//    his latest reported one this season, if it is what put him on reserve (InjuryHistory.Reserve).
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
        Map<String, InjuryHistory.Reserve> onReserve = onReserve(nflverse.latestWeeklyRosters());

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
            InjuryHistory.Reserve reserve = player.getGsisId() == null ? null : onReserve.get(player.getGsisId());
            if (reserve != null) {
                availability = Availability.IR;
                source = latestInjury.get(player.getId());
                if (source != null && !reserve.follows(source.getWeek())) {
                    // An older injury this season, not the one that put him on reserve.
                    source = null;
                }
            } else {
                source = currentReport.get(player.getId());
                availability = source == null ? Availability.AVAILABLE : fromGameStatus(source.getGameStatus());
            }
            counts.merge(availability, 1, Integer::sum);
            if (player.updateAvailability(availability, source == null ? null : source.getPrimaryInjury(), reserve)) {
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

    // The players (by gsis_id) on a reserve list in their newest week of the rosters, with how long
    // they have been on it. A player's newest week counts if it is the newest in the file, or the
    // week before when his team is on a bye; one older than that (no longer on a roster) doesn't.
    // The stretch runs back through his weeks on reserve until one that isn't (byes have no row,
    // so they don't break it). In a week a player is listed twice (traded), he is on reserve
    // only if both say so.
    static Map<String, InjuryHistory.Reserve> onReserve(List<WeeklyRosterEntry> rosters) {
        int newest = rosters.stream().mapToInt(WeeklyRosterEntry::week).max().orElse(0);
        Map<String, TreeMap<Integer, Boolean>> weeks = new HashMap<>();
        for (WeeklyRosterEntry entry : rosters) {
            if (!entry.gsisId().isBlank()) {
                weeks.computeIfAbsent(entry.gsisId(), id -> new TreeMap<>())
                    .merge(entry.week(), entry.isOnReserve(), Boolean::logicalAnd);
            }
        }
        Map<String, InjuryHistory.Reserve> reserve = new HashMap<>();
        weeks.forEach((gsisId, byWeek) -> {
            if (byWeek.lastKey() < newest - 1 || !byWeek.lastEntry().getValue()) {
                return;
            }
            int since = byWeek.lastKey();
            int count = 0;
            for (Map.Entry<Integer, Boolean> week : byWeek.descendingMap().entrySet()) {
                if (!week.getValue()) {
                    break;
                }
                since = week.getKey();
                count++;
            }
            reserve.put(gsisId, new InjuryHistory.Reserve(since, count));
        });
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
