package com.sidelined.backend.service;

import com.sidelined.backend.model.Availability;
import com.sidelined.backend.model.InjuryHistory;
import com.sidelined.backend.model.InjuryReport;
import com.sidelined.backend.model.NflTeam;
import com.sidelined.backend.model.Player;
import com.sidelined.backend.model.Position;
import com.sidelined.backend.model.Workload;
import com.sidelined.backend.repository.InjuryReportRepository;
import com.sidelined.backend.repository.JpaPlayerRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

// The rosters download and both tables are mocked: these check what availability each player gets.
class AvailabilitySyncJobTest {

    private static final int SEASON = 2026;
    private static final int THIS_WEEK = 13;

    private final NflverseClient nflverse = mock(NflverseClient.class);
    private final JpaPlayerRepository playerRepository = mock(JpaPlayerRepository.class);
    private final InjuryReportRepository injuryReportRepository = mock(InjuryReportRepository.class);
    private final AvailabilitySyncJob job = new AvailabilitySyncJob(nflverse, playerRepository, injuryReportRepository);

    private final Player nacua = player(1L, "00-0039075", "Puka Nacua", NflTeam.LAR, Position.WR);
    private final Player watson = player(2L, "00-0033537", "Deshaun Watson", NflTeam.CLE, Position.QB);
    private final Player kelce = player(3L, "00-0030506", "Travis Kelce", NflTeam.KC, Position.TE);
    private final Player chiefsDefense = Player.teamDefense(NflTeam.KC);

    private final List<InjuryReport> reports = new ArrayList<>();
    private final List<WeeklyRosterEntry> rosters = new ArrayList<>();

    private static Player player(Long id, String gsisId, String name, NflTeam team, Position position) {
        return new Player(id, gsisId, name, team, position, new Workload(0, 0));
    }

    private void report(Player player, int week, String injury, String status) {
        reports.add(new InjuryReport(player, SEASON, week, injury, null, status, null));
    }

    private void roster(Player player, int week, String status) {
        rosters.add(new WeeklyRosterEntry(player.getGsisId(), "LA", week, status));
    }

    @BeforeEach
    void everyoneActiveThisWeek() {
        when(playerRepository.findAll()).thenReturn(List.of(nacua, watson, kelce, chiefsDefense));
        when(nflverse.latestWeeklyRosters()).thenReturn(rosters);
        when(injuryReportRepository.findBySeason(SEASON)).thenReturn(reports);
        // Some report from this week, so it is the current week.
        report(chiefsDefense, THIS_WEEK, "Ankle", "Out");
        when(injuryReportRepository.findFirstByOrderBySeasonDescWeekDesc()).thenReturn(Optional.of(reports.get(0)));
        for (Player p : List.of(nacua, watson, kelce)) {
            roster(p, THIS_WEEK, "ACT");
        }
    }

    @SuppressWarnings("unchecked")
    private List<Player> saved() {
        ArgumentCaptor<List<Player>> captor = ArgumentCaptor.forClass(List.class);
        verify(playerRepository).saveAll(captor.capture());
        return captor.getValue();
    }

    @Test
    void playerOnAReserveListThisWeek_isIR_withHisLatestInjury_thoughHesOffTheReport() {
        // Out with a knee in week 9, on IR since: no report this week.
        report(nacua, 9, "Knee", "Out");
        rosters.clear();
        for (int week = 9; week <= THIS_WEEK; week++) {
            roster(nacua, week, "RES");
        }

        AvailabilitySyncJob.Result result = job.sync();

        assertEquals(Availability.IR, nacua.getAvailability());
        assertEquals("Knee", nacua.getInjury());
        assertEquals(1, result.injuredReserve());
    }

    @Test
    void playerWhoseTeamIsOnAByeThisWeek_isStillIR_fromLastWeeksRoster() {
        // Lamar Jackson, week 13 of 2026: Out with a thumb in week 9, on reserve from week 9 to 12,
        // and Baltimore had a bye in week 13, so he has no row in the newest week.
        report(watson, 9, "Thumb", "Out");
        rosters.removeIf(entry -> entry.gsisId().equals(watson.getGsisId()));
        roster(watson, 8, "ACT");
        for (int week = 9; week <= 12; week++) {
            roster(watson, week, "RES");
        }

        AvailabilitySyncJob.Result result = job.sync();

        assertEquals(Availability.IR, watson.getAvailability());
        assertEquals("Thumb", watson.getInjury());
        assertEquals(new InjuryHistory.Reserve(9, 4), watson.getReserve());
        assertEquals(1, result.injuredReserve());
    }

    @Test
    void playerLastListedTwoWeeksAgo_isntOnARosterAnyMore_soNotIR() {
        rosters.removeIf(entry -> entry.gsisId().equals(watson.getGsisId()));
        roster(watson, THIS_WEEK - 2, "RES");

        job.sync();

        assertEquals(Availability.AVAILABLE, watson.getAvailability());
        assertNull(watson.getReserve());
    }

    @Test
    void reserveStretch_countsBackToHisLastActiveWeek_skippingByes() {
        // Active through week 6, on reserve from week 7, bye in week 11.
        rosters.clear();
        for (int week = 1; week <= 13; week++) {
            if (week != 11) {
                roster(nacua, week, week < 7 ? "ACT" : "RES");
            }
        }

        assertEquals(Map.of(nacua.getGsisId(), new InjuryHistory.Reserve(7, 6)),
            AvailabilitySyncJob.onReserve(rosters));
    }

    @Test
    void irPlayerWithNoInjuryReportedThisSeason_hasNoInjury() {
        // Davante Adams, 2026: never on a game-status report, on reserve since week 7.
        rosters.clear();
        for (int week = 7; week <= THIS_WEEK; week++) {
            roster(kelce, week, "RES");
        }

        job.sync();

        assertEquals(Availability.IR, kelce.getAvailability());
        assertNull(kelce.getInjury());
    }

    @Test
    void irPlayer_doesntTakeAnOlderInjuryThisSeason_thatHeRecoveredFrom() {
        // A knee in week 2, then on reserve from week 8 for something never reported.
        report(kelce, 2, "Knee", "Out");
        rosters.clear();
        for (int week = 8; week <= THIS_WEEK; week++) {
            roster(kelce, week, "RES");
        }

        job.sync();

        assertEquals(Availability.IR, kelce.getAvailability());
        assertNull(kelce.getInjury());
    }

    @Test
    void outDoubtfulAndQuestionable_comeFromThisWeeksReport() {
        report(nacua, THIS_WEEK, "Hamstring", "Out");
        report(watson, THIS_WEEK, "Ankle", "Doubtful");
        report(kelce, THIS_WEEK, "Knee", "Questionable");

        AvailabilitySyncJob.Result result = job.sync();

        assertEquals(Availability.OUT, nacua.getAvailability());
        assertEquals("Hamstring", nacua.getInjury());
        assertEquals(Availability.DOUBTFUL, watson.getAvailability());
        assertEquals(Availability.QUESTIONABLE, kelce.getAvailability());
        assertEquals(new AvailabilitySyncJob.Result(3, 0, 1, 1, 1), result);
    }

    @Test
    void lastWeeksReport_doesntCount() {
        report(kelce, THIS_WEEK - 1, "Knee", "Out");

        job.sync();

        assertEquals(Availability.AVAILABLE, kelce.getAvailability());
        assertNull(kelce.getInjury());
    }

    @Test
    void restDayOrPersonalMatter_doesntCount() {
        report(kelce, THIS_WEEK, "Not injury related - resting player", "Out");
        report(watson, THIS_WEEK, "Not injury related - personal matter", "Questionable");

        job.sync();

        assertEquals(Availability.AVAILABLE, kelce.getAvailability());
        assertEquals(Availability.AVAILABLE, watson.getAvailability());
    }

    @Test
    void onlyOnThePracticeReport_noGameStatus_isAvailable() {
        report(kelce, THIS_WEEK, "Knee", null);

        job.sync();

        assertEquals(Availability.AVAILABLE, kelce.getAvailability());
    }

    @Test
    void playerWhoCameOffIR_isAvailableAgain() {
        // On reserve last week, active this week.
        nacua.updateAvailability(Availability.IR, "Knee");
        roster(nacua, THIS_WEEK - 1, "RES");

        job.sync();

        assertEquals(Availability.AVAILABLE, nacua.getAvailability());
        assertNull(nacua.getInjury());
        assertTrue(saved().contains(nacua));
    }

    @Test
    void reserveListTrumpsThisWeeksReport() {
        report(nacua, THIS_WEEK, "Knee", "Questionable");
        rosters.clear();
        roster(nacua, THIS_WEEK, "RES");

        job.sync();

        assertEquals(Availability.IR, nacua.getAvailability());
    }

    @Test
    void teamDefenses_areLeftAlone_andUnchangedPlayersArentSaved() {
        // Everyone was already AVAILABLE.
        for (Player p : List.of(nacua, watson, kelce)) {
            p.updateAvailability(Availability.AVAILABLE, null);
        }

        AvailabilitySyncJob.Result result = job.sync();

        assertTrue(saved().isEmpty());
        assertEquals(0, result.updated());
        assertEquals(Availability.AVAILABLE, chiefsDefense.getAvailability());
    }

    @Test
    void gameStatusWords_mapToAvailabilities_ignoringCase() {
        assertEquals(Availability.OUT, AvailabilitySyncJob.fromGameStatus(" OUT "));
        assertEquals(Availability.DOUBTFUL, AvailabilitySyncJob.fromGameStatus("doubtful"));
        assertEquals(Availability.QUESTIONABLE, AvailabilitySyncJob.fromGameStatus("Questionable"));
        assertEquals(Availability.AVAILABLE, AvailabilitySyncJob.fromGameStatus("Note"));
        assertEquals(Availability.AVAILABLE, AvailabilitySyncJob.fromGameStatus(null));
    }
}
