package com.sidelined.backend.model;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

// Turns a player's weekly injury report rows into injuries. The rules:
//  - Rows for the same body part (primary injury) in back-to-back weeks are one injury. One
//    missing week in between (a bye) doesn't end it; two or more do, as does a new season or a
//    different body part. A row while on injured reserve continues the injury before it,
//    however long the gap (he is back at practice, designated to return).
//  - Games missed: the weeks of the injury the player was listed Out.
//  - Status: Active if the injury is on the current week's report as Out or Doubtful,
//    Recovering if it is on it with any other game status (Questionable), Playing through if it
//    is only on the practice report (no game status, so he is expected to play), Recovered if it
//    isn't on it.
//  - A player on injured reserve drops off the weekly report, so for him (see Reserve) the injury
//    that put him there stays Active, and every game his team plays while he is on reserve
//    counts as a game missed. That injury is his latest one, if it was last reported this season no more than
//    two weeks before he went on reserve, or last season if he has been on reserve since week 1.
//    Otherwise the team never reported it, and an injury with no body part is added for the stretch.
// Rows that aren't an injury (no injury given, or "Not injury related - resting player") are
// left out.
public final class InjuryHistory {

    // The latest week any report is for: what "the current week's report" means.
    public record ReportWeek(int season, int week) {
    }

    // More than this many weeks between two rows (a gap of 2 or more missing weeks) starts a new injury.
    private static final int MAX_WEEKS_APART = 2;

    private static final String NOT_AN_INJURY = "not injury related";

    private InjuryHistory() {
    }

    // A player's current stretch on a reserve list (IR, PUP or NFI) this season: the week it began,
    // and how many weeks of it his team has played (a bye has no roster, so it isn't counted).
    public record Reserve(int sinceWeek, int weeks) {

        // Whether an injury last reported in `week` of this season is what put him on reserve:
        // reported no more than MAX_WEEKS_APART weeks before, or while on reserve (a player
        // designated to return shows up on the practice report).
        public boolean follows(int week) {
            return week >= sinceWeek - MAX_WEEKS_APART;
        }
    }

    // The player's injuries, oldest first. Each takes the id of its first report row, so it keeps
    // the same id as later weeks are added to it.
    public static List<Injury> of(Long playerId, List<InjuryReport> reports, ReportWeek current) {
        return of(playerId, reports, current, null);
    }

    // The same, for a player who may be on injured reserve (reserve, null when he isn't). See
    // the rules above. The injury added for an unreported one has no id and no body part.
    public static List<Injury> of(Long playerId, List<InjuryReport> reports, ReportWeek current,
                                  Reserve reserve) {
        List<InjuryReport> rows = reports.stream()
            .filter(InjuryHistory::isInjury)
            .sorted(Comparator.comparingInt(InjuryReport::getSeason).thenComparingInt(InjuryReport::getWeek))
            .toList();

        List<List<InjuryReport>> spells = new ArrayList<>();
        for (InjuryReport row : rows) {
            if (spells.isEmpty() || !(continues(last(spells.get(spells.size() - 1)), row)
                    || backFromReserve(last(spells.get(spells.size() - 1)), row, reserve, current))) {
                spells.add(new ArrayList<>());
            }
            spells.get(spells.size() - 1).add(row);
        }
        List<Injury> injuries = new ArrayList<>();
        for (List<InjuryReport> spell : spells) {
            injuries.add(injury(playerId, spell, current));
        }

        if (reserve != null && current != null) {
            List<InjuryReport> latest = spells.isEmpty() ? null : spells.get(spells.size() - 1);
            if (latest != null && putOnReserve(latest, reserve, current)) {
                Injury injury = injuries.remove(injuries.size() - 1);
                // Weeks Out before going on reserve, then every week on it (a week Out and on
                // reserve both counts once).
                int outBefore = (int) latest.stream()
                    .filter(row -> row.getSeason() < current.season() || row.getWeek() < reserve.sinceWeek())
                    .filter(row -> isStatus(row, "Out"))
                    .count();
                injuries.add(new Injury(injury.id(), playerId, injury.season(), injury.week(), injury.bodyPart(),
                    injury.type(), outBefore + reserve.weeks(), InjuryStatus.ACTIVE));
            } else {
                injuries.add(new Injury(null, playerId, current.season(), reserve.sinceWeek(), null, null,
                    reserve.weeks(), InjuryStatus.ACTIVE));
            }
        }
        return injuries;
    }

    // Whether this spell of reports is the injury that put the player on reserve (see the rules above).
    private static boolean putOnReserve(List<InjuryReport> spell, Reserve reserve, ReportWeek current) {
        InjuryReport last = last(spell);
        if (last.getSeason() == current.season()) {
            return reserve.follows(last.getWeek());
        }
        return last.getSeason() == current.season() - 1 && reserve.sinceWeek() <= 1;
    }

    // A player designated to return from reserve shows up on the practice report again, weeks
    // after his last report: still the same injury.
    private static boolean backFromReserve(InjuryReport last, InjuryReport next, Reserve reserve,
                                           ReportWeek current) {
        return reserve != null && current != null
            && last.getSeason() == current.season() && next.getSeason() == current.season()
            && next.getWeek() >= reserve.sinceWeek()
            && bodyPart(last).equals(bodyPart(next));
    }

    private static InjuryReport last(List<InjuryReport> spell) {
        return spell.get(spell.size() - 1);
    }

    // Whether a report row is about an injury: it names one, and it isn't a rest day or
    // personal matter ("Not injury related - resting player").
    public static boolean isInjury(InjuryReport row) {
        return row.getPrimaryInjury() != null
            && !row.getPrimaryInjury().toLowerCase(Locale.ROOT).startsWith(NOT_AN_INJURY);
    }

    private static boolean continues(InjuryReport last, InjuryReport next) {
        return last.getSeason() == next.getSeason()
            && next.getWeek() - last.getWeek() <= MAX_WEEKS_APART
            && bodyPart(last).equals(bodyPart(next));
    }

    private static String bodyPart(InjuryReport row) {
        return row.getPrimaryInjury().trim().toLowerCase(Locale.ROOT);
    }

    private static Injury injury(Long playerId, List<InjuryReport> spell, ReportWeek current) {
        InjuryReport first = spell.get(0);
        InjuryReport last = spell.get(spell.size() - 1);
        int gamesMissed = (int) spell.stream().filter(row -> isStatus(row, "Out")).count();
        // nflverse's reports have no injury type ("Strain"), only the body part.
        return new Injury(first.getId(), playerId, first.getSeason(), first.getWeek(),
            first.getPrimaryInjury(), null, gamesMissed, status(last, current));
    }

    private static InjuryStatus status(InjuryReport last, ReportWeek current) {
        boolean onCurrentReport = current != null
            && last.getSeason() == current.season() && last.getWeek() == current.week();
        if (!onCurrentReport) {
            return InjuryStatus.RECOVERED;
        }
        if (isStatus(last, "Out") || isStatus(last, "Doubtful")) {
            return InjuryStatus.ACTIVE;
        }
        return last.getGameStatus() == null ? InjuryStatus.PLAYING_THROUGH : InjuryStatus.RECOVERING;
    }

    private static boolean isStatus(InjuryReport row, String status) {
        return status.equalsIgnoreCase(row.getGameStatus());
    }
}
