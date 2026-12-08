package com.sidelined.backend.model;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.ArrayList;
import java.util.List;

import static com.sidelined.backend.model.InjuryStatus.*;
import static org.junit.jupiter.api.Assertions.*;

// The rules that turn weekly injury report rows into injuries.
class InjuryHistoryTest {

    private static final Long PLAYER_ID = 7L;
    private static final Player PLAYER =
        new Player(PLAYER_ID, "00-0000007", "Test Player", NflTeam.KC, Position.WR, new Workload(0, 0));
    // The current week's report, unless a test says otherwise.
    private static final InjuryHistory.ReportWeek CURRENT = new InjuryHistory.ReportWeek(2026, 10);

    private long nextId = 100;

    private InjuryReport row(int season, int week, String injury, String gameStatus) {
        InjuryReport report = new InjuryReport(PLAYER, season, week, injury, null, gameStatus,
            "Did Not Participate In Practice");
        ReflectionTestUtils.setField(report, "id", nextId++);
        return report;
    }

    private static List<Injury> history(InjuryReport... rows) {
        return InjuryHistory.of(PLAYER_ID, List.of(rows), CURRENT);
    }

    // ---------- Grouping ----------

    @Test
    void backToBackWeeks_sameBodyPart_areOneInjury() {
        List<Injury> injuries = history(
            row(2025, 3, "Hamstring", "Questionable"),
            row(2025, 4, "Hamstring", "Out"),
            row(2025, 5, "Hamstring", "Out"));

        assertEquals(1, injuries.size());
        Injury hamstring = injuries.get(0);
        assertEquals(2025, hamstring.season());
        assertEquals(3, hamstring.week(), "an injury is dated by its first week");
        assertEquals("Hamstring", hamstring.bodyPart());
        assertEquals(PLAYER_ID, hamstring.playerId());
    }

    @Test
    void byeWeekInTheMiddle_doesntEndTheInjury() {
        // Week 7 is the team's bye: no report that week.
        List<Injury> injuries = history(
            row(2025, 5, "Ankle", "Out"),
            row(2025, 6, "Ankle", "Out"),
            row(2025, 8, "Ankle", "Out"),
            row(2025, 9, "Ankle", "Questionable"));

        assertEquals(1, injuries.size());
        assertEquals(5, injuries.get(0).week());
        assertEquals(3, injuries.get(0).gamesMissed(), "the bye isn't a game missed");
    }

    @Test
    void gapOfTwoOrMoreWeeks_startsANewInjury() {
        // Weeks 6 and 7 missing.
        List<Injury> injuries = history(
            row(2025, 5, "Knee", "Out"),
            row(2025, 8, "Knee", "Questionable"));

        assertEquals(List.of(5, 8), injuries.stream().map(Injury::week).toList());
    }

    @Test
    void differentBodyPart_startsANewInjury_evenTheNextWeek() {
        List<Injury> injuries = history(
            row(2025, 5, "Knee", "Out"),
            row(2025, 6, "Ankle", "Questionable"),
            row(2025, 7, "Knee", "Questionable"));

        assertEquals(List.of("Knee", "Ankle", "Knee"), injuries.stream().map(Injury::bodyPart).toList());
    }

    @Test
    void bodyPart_ignoresCaseAndSpaces() {
        List<Injury> injuries = history(row(2025, 5, "Knee", "Out"), row(2025, 6, " knee ", "Out"));

        assertEquals(1, injuries.size());
    }

    @Test
    void newSeason_startsANewInjury() {
        // The Super Bowl (week 22) and the next season's week 1.
        List<Injury> injuries = history(row(2024, 22, "Knee", "Out"), row(2025, 1, "Knee", "Out"));

        assertEquals(List.of(2024, 2025), injuries.stream().map(Injury::season).toList());
    }

    @Test
    void regularSeasonIntoPlayoffs_isOneInjury() {
        List<Injury> injuries = history(row(2025, 18, "Groin", "Out"), row(2025, 19, "Groin", "Out"));

        assertEquals(1, injuries.size());
    }

    @Test
    void rowsInAnyOrder_areSortedByWeekFirst() {
        List<Injury> injuries = history(
            row(2025, 6, "Hip", "Out"),
            row(2024, 2, "Hip", "Out"),
            row(2025, 5, "Hip", "Out"));

        assertEquals(List.of(2024, 2025), injuries.stream().map(Injury::season).toList());
        assertEquals(5, injuries.get(1).week());
    }

    @Test
    void injuryKeepsTheIdOfItsFirstRow() {
        InjuryReport first = row(2025, 5, "Knee", "Out");
        InjuryReport second = row(2025, 6, "Knee", "Out");

        assertEquals(first.getId(), history(second, first).get(0).id());
    }

    @Test
    void rowsThatArentAnInjury_areLeftOut() {
        List<Injury> injuries = history(
            row(2025, 5, "Not injury related - resting player", null),
            row(2025, 6, "Not Injury Related - personal matter", "Out"),
            row(2025, 7, null, "Out"),
            row(2025, 8, "Shoulder", "Questionable"));

        assertEquals(List.of("Shoulder"), injuries.stream().map(Injury::bodyPart).toList());
    }

    @Test
    void noRows_noInjuries() {
        assertEquals(List.of(), history());
    }

    @Test
    void typeIsNull_theReportsDontHaveOne() {
        assertNull(history(row(2025, 5, "Knee", "Out")).get(0).type());
    }

    // ---------- Games missed ----------

    @Test
    void gamesMissed_countsTheWeeksListedOut() {
        List<Injury> injuries = history(
            row(2025, 3, "Calf", "Questionable"),
            row(2025, 4, "Calf", "Out"),
            row(2025, 5, "Calf", "Doubtful"),
            row(2025, 6, "Calf", "Out"),
            row(2025, 7, "Calf", null));

        assertEquals(2, injuries.get(0).gamesMissed());
    }

    @Test
    void gamesMissed_neverListedOut_isZero() {
        assertEquals(0, history(row(2025, 3, "Calf", "Questionable")).get(0).gamesMissed());
    }

    // ---------- Status ----------

    @Test
    void onTheCurrentReport_asOut_isActive() {
        assertEquals(ACTIVE, history(row(2026, 9, "Ankle", "Questionable"), row(2026, 10, "Ankle", "Out"))
            .get(0).status());
    }

    @Test
    void onTheCurrentReport_asDoubtful_isActive() {
        assertEquals(ACTIVE, history(row(2026, 10, "Ankle", "Doubtful")).get(0).status());
    }

    @Test
    void onTheCurrentReport_asQuestionable_isRecovering() {
        assertEquals(RECOVERING, history(row(2026, 9, "Ankle", "Out"), row(2026, 10, "Ankle", "Questionable"))
            .get(0).status());
    }

    @Test
    void onlyOnTheCurrentPracticeReport_noGameStatus_isPlayingThrough() {
        // Myles Garrett, weeks 12 and 13 of 2026: Limited in practice with a knee, no game
        // status, and playing every snap he usually does.
        assertEquals(PLAYING_THROUGH, history(row(2026, 9, "Knee", "Questionable"), row(2026, 10, "Knee", null))
            .get(0).status());
    }

    @Test
    void notOnTheCurrentReport_isRecovered() {
        // Out last week; not listed this week.
        assertEquals(RECOVERED, history(row(2026, 9, "Ankle", "Out")).get(0).status());
        // Same week number, last season.
        assertEquals(RECOVERED, history(row(2025, 10, "Ankle", "Out")).get(0).status());
    }

    @Test
    void onlyTheInjuryOnTheCurrentReport_isntRecovered() {
        // An old knee injury, then a new ankle injury this week.
        List<Injury> injuries = history(
            row(2026, 2, "Knee", "Out"),
            row(2026, 10, "Ankle", "Out"));

        assertEquals(List.of(RECOVERED, ACTIVE), injuries.stream().map(Injury::status).toList());
    }

    @Test
    void onTheCurrentReport_butNotForAnInjury_leavesTheLastInjuryRecovered() {
        // Out last week with a knee injury; this week only resting.
        List<Injury> injuries = history(
            row(2026, 9, "Knee", "Out"),
            row(2026, 10, "Not injury related - resting player", null));

        assertEquals(List.of(RECOVERED), injuries.stream().map(Injury::status).toList());
    }

    // ---------- Injured reserve ----------

    @Test
    void playerOnInjuredReserve_keepsHisLatestInjuryActive_afterDroppingOffTheReport() {
        // Out with a hamstring in week 8, then onto IR from week 9: no longer on the weekly report.
        List<InjuryReport> rows = List.of(row(2026, 2, "Knee", "Out"), row(2026, 8, "Hamstring", "Out"));

        List<Injury> injuries = InjuryHistory.of(PLAYER_ID, rows, CURRENT, new InjuryHistory.Reserve(9, 2));

        assertEquals(List.of(RECOVERED, ACTIVE), injuries.stream().map(Injury::status).toList());
        assertEquals("Hamstring", injuries.get(1).bodyPart());
    }

    @Test
    void sameRows_offInjuredReserve_areRecovered() {
        List<InjuryReport> rows = List.of(row(2026, 8, "Hamstring", "Out"));

        assertEquals(RECOVERED, InjuryHistory.of(PLAYER_ID, rows, CURRENT, null).get(0).status());
    }

    @Test
    void weeksOnInjuredReserve_countAsGamesMissed_withAWeekOutAndOnReserveCountedOnce() {
        // Lamar Jackson in 2026: Out with a thumb in week 9, on reserve weeks 9 to 12, bye in 13.
        InjuryHistory.ReportWeek week13 = new InjuryHistory.ReportWeek(2026, 13);
        List<InjuryReport> rows = List.of(row(2026, 5, "Ankle", "Out"), row(2026, 6, "Ankle", "Out"),
            row(2026, 9, "Thumb", "Out"));

        List<Injury> injuries = InjuryHistory.of(PLAYER_ID, rows, week13, new InjuryHistory.Reserve(9, 4));

        Injury thumb = injuries.get(1);
        assertEquals("Thumb", thumb.bodyPart());
        assertEquals(ACTIVE, thumb.status());
        assertEquals(4, thumb.gamesMissed());
        assertEquals(RECOVERED, injuries.get(0).status());
        assertEquals(2, injuries.get(0).gamesMissed());
    }

    @Test
    void weeksOutBeforeGoingOnReserve_addToTheWeeksOnIt() {
        // Out weeks 6 and 7, on reserve from week 8 for 3 weeks.
        List<InjuryReport> rows = List.of(row(2026, 6, "Knee", "Out"), row(2026, 7, "Knee", "Out"));

        Injury knee = InjuryHistory.of(PLAYER_ID, rows, CURRENT, new InjuryHistory.Reserve(8, 3)).get(0);

        assertEquals(5, knee.gamesMissed());
    }

    @Test
    void onReserve_withNoInjuryReportedThisSeason_getsAnUnreportedInjury_andLastSeasonsStaysRecovered() {
        // Davante Adams in 2026: a hamstring last season, then on reserve from week 7 with no
        // injury on any report.
        List<InjuryReport> rows = List.of(row(2025, 10, "Hamstring", "Out"));

        List<Injury> injuries = InjuryHistory.of(PLAYER_ID, rows, CURRENT, new InjuryHistory.Reserve(7, 4));

        assertEquals(2, injuries.size());
        assertEquals(RECOVERED, injuries.get(0).status());
        Injury unreported = injuries.get(1);
        assertNull(unreported.bodyPart());
        assertNull(unreported.id());
        assertEquals(2026, unreported.season());
        assertEquals(7, unreported.week());
        assertEquals(4, unreported.gamesMissed());
        assertEquals(ACTIVE, unreported.status());
    }

    @Test
    void onReserve_withNoReportsAtAll_stillGetsTheUnreportedInjury() {
        List<Injury> injuries = InjuryHistory.of(PLAYER_ID, List.of(), CURRENT, new InjuryHistory.Reserve(3, 7));

        assertEquals(1, injuries.size());
        assertEquals(ACTIVE, injuries.get(0).status());
    }

    @Test
    void anInjuryHeRecoveredFromWeeksBefore_isntWhatPutHimOnReserve() {
        // A knee in week 2, then on reserve from week 8.
        List<InjuryReport> rows = List.of(row(2026, 2, "Knee", "Out"));

        List<Injury> injuries = InjuryHistory.of(PLAYER_ID, rows, CURRENT, new InjuryHistory.Reserve(8, 3));

        assertEquals(List.of(RECOVERED, ACTIVE), injuries.stream().map(Injury::status).toList());
        assertNull(injuries.get(1).bodyPart());
    }

    @Test
    void onReserveSinceWeek1_withLastSeasonsInjury_keepsThatInjuryActive() {
        // Torn ACL late last season, on reserve (PUP) from the start of this one.
        List<InjuryReport> rows = List.of(row(2025, 16, "Knee", "Out"), row(2025, 17, "Knee", "Out"));

        List<Injury> injuries = InjuryHistory.of(PLAYER_ID, rows, CURRENT, new InjuryHistory.Reserve(1, 9));

        assertEquals(1, injuries.size());
        assertEquals(ACTIVE, injuries.get(0).status());
        assertEquals(11, injuries.get(0).gamesMissed());
    }

    @Test
    void reportedWhileOnReserve_designatedToReturn_staysTheSameInjury() {
        // Out week 5, on reserve from 6, back at practice (no game status) in week 10.
        List<InjuryReport> rows = List.of(row(2026, 5, "Ankle", "Out"), row(2026, 10, "Ankle", null));

        List<Injury> injuries = InjuryHistory.of(PLAYER_ID, rows, CURRENT, new InjuryHistory.Reserve(6, 5));

        assertEquals(1, injuries.size());
        assertEquals(ACTIVE, injuries.get(0).status());
        assertEquals("Ankle", injuries.get(0).bodyPart());
        assertEquals(6, injuries.get(0).gamesMissed());
    }

    @Test
    void noReportsAtAll_everythingIsRecovered() {
        List<InjuryReport> rows = new ArrayList<>(List.of(row(2026, 10, "Knee", "Out")));

        assertEquals(RECOVERED, InjuryHistory.of(PLAYER_ID, rows, null).get(0).status());
    }
}
