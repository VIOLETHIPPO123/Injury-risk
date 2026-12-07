package com.sidelined.backend.service;

import com.sidelined.backend.exception.NflverseUnavailableException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

// nflverse is replaced by a mock server, so nothing is downloaded. The CSV is in the shape of
// nflverse's real files, with only the columns that matter filled in.
class NflverseClientTest {

    private static final String BASE = "https://nflverse.example/download";
    private static final String PLAYERS_URL = BASE + "/players/players.csv";
    private static final String CHART_2026_URL = BASE + "/depth_charts/depth_charts_2026.csv";
    private static final String CHART_2025_URL = BASE + "/depth_charts/depth_charts_2025.csv";
    private static final MediaType CSV = MediaType.parseMediaType("text/csv");

    private static final String SNAPS_2026_URL = BASE + "/snap_counts/snap_counts_2026.csv";
    private static final String SNAPS_HEADER = "game_id,pfr_game_id,season,game_type,week,player,pfr_player_id,"
        + "position,team,opponent,offense_snaps,offense_pct,defense_snaps,defense_pct,st_snaps,st_pct\n";

    private static final String CHART_HEADER =
        "dt,team,player_name,espn_id,gsis_id,pos_grp_id,pos_grp,pos_id,pos_name,pos_abb,pos_slot,pos_rank\n";

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer nflverse = MockRestServiceServer.bindTo(builder).build();
    private final Clock november2026 = Clock.fixed(Instant.parse("2026-11-17T20:00:00Z"), ZoneOffset.UTC);
    private final NflverseClient client = new NflverseClient(builder, BASE, november2026);

    // ---------- Players ----------

    @Test
    void players_readsBothIdsNameAndPosition_pastQuotedColumnsWithCommas() {
        // Arrange: the second player has no Pro Football Reference id.
        String csv = "gsis_id,display_name,first_name,pfr_id,position_group,position,headshot,latest_team,status\n"
            + "00-0038389,Israel Abanikanda,Israel,AbanIs00,RB,RB,\"https://static.www.nfl.com/image/upload/f_auto,q_auto/league/x\",DAL,ACT\n"
            + "00-0033873,Patrick Mahomes,Patrick,,QB,QB,,KC,ACT\n";
        nflverse.expect(requestTo(PLAYERS_URL)).andRespond(withSuccess(csv, CSV));

        // Act
        List<NflversePlayer> players = client.players();

        // Assert
        nflverse.verify();
        assertEquals(List.of(
            new NflversePlayer("00-0038389", "AbanIs00", "Israel Abanikanda", "RB"),
            new NflversePlayer("00-0033873", "", "Patrick Mahomes", "QB")), players);
    }

    @Test
    void players_fileMissing_throws() {
        nflverse.expect(requestTo(PLAYERS_URL)).andRespond(withResourceNotFound());

        assertThrows(NflverseUnavailableException.class, client::players);
    }

    @Test
    void players_serverError_throws() {
        nflverse.expect(requestTo(PLAYERS_URL)).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        assertThrows(NflverseUnavailableException.class, client::players);
    }

    @Test
    void players_nflverseUnreachable_throws() {
        nflverse.expect(requestTo(PLAYERS_URL)).andRespond(withException(new IOException("connection reset")));

        assertThrows(NflverseUnavailableException.class, client::players);
    }

    @Test
    void players_fileWithoutAColumnWeRead_throws() {
        // nflverse renamed display_name.
        nflverse.expect(requestTo(PLAYERS_URL))
            .andRespond(withSuccess("gsis_id,pfr_id,full_name,position\n00-0033873,MahoPa00,Patrick Mahomes,QB\n", CSV));

        assertThrows(NflverseUnavailableException.class, client::players);
    }

    // ---------- Depth chart ----------

    @Test
    void latestDepthChart_readsOnlyTheNewestSnapshot() {
        // Arrange: the file is newest first; the second snapshot is yesterday's.
        String csv = CHART_HEADER
            + "2026-11-15T14:41:31Z,ARI,Josh Sweat,3693166,00-0034381,16,Base 4-3 D,11,Left Defensive End,LDE,1,1\n"
            + "2026-11-15T14:41:31Z,LA,Matthew Stafford,12483,00-0026498,21,3WR 1TE,8,Quarterback,QB,5,1\n"
            + "2026-11-15T14:41:31Z,LA,Somebody Else,1,00-0030000,21,3WR 1TE,8,Quarterback,QB,5,2\n"
            + "2026-11-14T14:04:32Z,ARI,Josh Sweat,3693166,00-0034381,16,Base 4-3 D,11,Left Defensive End,LDE,1,1\n"
            + "2026-11-14T14:04:32Z,ARI,Cut Yesterday,2,00-0031111,16,Base 4-3 D,11,Left Defensive End,LDE,1,2\n";
        nflverse.expect(requestTo(CHART_2026_URL)).andRespond(withSuccess(csv, CSV));

        // Act
        List<DepthChartEntry> chart = client.latestDepthChart();

        // Assert
        nflverse.verify();
        assertEquals(List.of(
            new DepthChartEntry("00-0034381", "ARI", "LDE", "1", 1),
            new DepthChartEntry("00-0026498", "LA", "QB", "5", 1),
            new DepthChartEntry("00-0030000", "LA", "QB", "5", 2)), chart);
    }

    @Test
    void latestDepthChart_noFileForThisYearYet_usesLastYears() {
        // Arrange: in January and February the season that started last year is still current.
        Clock january2027 = Clock.fixed(Instant.parse("2027-01-12T20:00:00Z"), ZoneOffset.UTC);
        NflverseClient januaryClient = new NflverseClient(builder, BASE, january2027);
        nflverse.expect(requestTo(BASE + "/depth_charts/depth_charts_2027.csv")).andRespond(withResourceNotFound());
        nflverse.expect(requestTo(CHART_2026_URL)).andRespond(withSuccess(CHART_HEADER
            + "2027-01-11T14:00:00Z,KC,Patrick Mahomes,3139477,00-0033873,21,3WR 1TE,8,Quarterback,QB,5,1\n", CSV));

        // Act
        List<DepthChartEntry> chart = januaryClient.latestDepthChart();

        // Assert
        nflverse.verify();
        assertEquals(List.of(new DepthChartEntry("00-0033873", "KC", "QB", "5", 1)), chart);
    }

    @Test
    void latestDepthChart_noFileForEitherYear_throws() {
        nflverse.expect(requestTo(CHART_2026_URL)).andRespond(withResourceNotFound());
        nflverse.expect(requestTo(CHART_2025_URL)).andRespond(withResourceNotFound());

        assertThrows(NflverseUnavailableException.class, client::latestDepthChart);
    }

    @Test
    void latestDepthChart_rankThatIsntANumber_sortsLast() {
        nflverse.expect(requestTo(CHART_2026_URL)).andRespond(withSuccess(CHART_HEADER
            + "2026-11-15T14:41:31Z,KC,Patrick Mahomes,3139477,00-0033873,21,3WR 1TE,8,Quarterback,QB,5,NA\n", CSV));

        assertEquals(Integer.MAX_VALUE, client.latestDepthChart().get(0).rank());
    }

    // ---------- Snap counts ----------

    @Test
    void snapCounts_addsOffenseDefenseAndSpecialTeams_forEveryGameInTheFile() {
        // Arrange: a lineman who also blocks on kicks, a quarterback, and a playoff game.
        String csv = SNAPS_HEADER
            + "2026_01_ARI_LAC,202609130sdg,2026,REG,1,Cole Strange,StraCo01,G,LAC,ARI,55,1,0,0,2,0.08\n"
            + "2026_02_IND_KC,202609200kan,2026,REG,2,Patrick Mahomes,MahoPa00,QB,KC,IND,80,1,0,0,0,0\n"
            + "2026_19_BUF_KC,202701160kan,2026,WC,19,Patrick Mahomes,MahoPa00,QB,KC,BUF,71.0,1,,0,0,0\n";
        nflverse.expect(requestTo(SNAPS_2026_URL)).andRespond(withSuccess(csv, CSV));

        // Act
        List<SnapCount> snapCounts = client.snapCounts();

        // Assert
        nflverse.verify();
        assertEquals(List.of(
            new SnapCount("StraCo01", "Cole Strange", "LAC", 2026, 1, 57),
            new SnapCount("MahoPa00", "Patrick Mahomes", "KC", 2026, 2, 80),
            new SnapCount("MahoPa00", "Patrick Mahomes", "KC", 2026, 19, 71)), snapCounts);
    }

    @Test
    void weeklyRosters_readEachPlayersTeamAndStatusByWeek() {
        // Arrange: columns trimmed to the ones read, plus one around them.
        String csv = "season,team,status,full_name,gsis_id,week,game_type\n"
            + "2026,LA,ACT,Puka Nacua,00-0039075,9,REG\n"
            + "2026,LA,RES,Puka Nacua,00-0039075,10,REG\n"
            + "2026,CLE,INA,Deshaun Watson,00-0033537,x,REG\n";
        nflverse.expect(requestTo(BASE + "/weekly_rosters/roster_weekly_2026.csv")).andRespond(withSuccess(csv, CSV));

        // Act
        List<WeeklyRosterEntry> rosters = client.weeklyRosters(2026).orElseThrow();

        // Assert: the row with no week number is left out.
        nflverse.verify();
        assertEquals(List.of(
            new WeeklyRosterEntry("00-0039075", "LA", 9, "ACT"),
            new WeeklyRosterEntry("00-0039075", "LA", 10, "RES")), rosters);
        assertTrue(rosters.get(1).isOnReserve());
        assertFalse(rosters.get(0).isOnReserve());
    }

    @Test
    void latestWeeklyRosters_noFileForThisYearYet_usesLastYears() {
        Clock january2027 = Clock.fixed(Instant.parse("2027-01-19T20:00:00Z"), ZoneOffset.UTC);
        NflverseClient januaryClient = new NflverseClient(builder, BASE, january2027);
        nflverse.expect(requestTo(BASE + "/weekly_rosters/roster_weekly_2027.csv")).andRespond(withResourceNotFound());
        nflverse.expect(requestTo(BASE + "/weekly_rosters/roster_weekly_2026.csv"))
            .andRespond(withSuccess("team,status,gsis_id,week\nKC,ACT,00-0033873,19\n", CSV));

        assertEquals(List.of(new WeeklyRosterEntry("00-0033873", "KC", 19, "ACT")), januaryClient.latestWeeklyRosters());
    }

    @Test
    void snapCounts_noFileForThisYearYet_usesLastYears() {
        // Arrange: the playoffs in January belong to the season that started last year.
        Clock january2027 = Clock.fixed(Instant.parse("2027-01-19T20:00:00Z"), ZoneOffset.UTC);
        NflverseClient januaryClient = new NflverseClient(builder, BASE, january2027);
        nflverse.expect(requestTo(BASE + "/snap_counts/snap_counts_2027.csv")).andRespond(withResourceNotFound());
        nflverse.expect(requestTo(SNAPS_2026_URL)).andRespond(withSuccess(SNAPS_HEADER
            + "2026_19_BUF_KC,202701160kan,2026,WC,19,Patrick Mahomes,MahoPa00,QB,KC,BUF,71,1,0,0,0,0\n", CSV));

        // Act
        List<SnapCount> snapCounts = januaryClient.snapCounts();

        // Assert
        nflverse.verify();
        assertEquals(List.of(new SnapCount("MahoPa00", "Patrick Mahomes", "KC", 2026, 19, 71)), snapCounts);
    }

    @Test
    void snapCounts_aCountThatIsntANumber_throws() {
        nflverse.expect(requestTo(SNAPS_2026_URL)).andRespond(withSuccess(SNAPS_HEADER
            + "2026_02_IND_KC,202609200kan,2026,REG,2,Patrick Mahomes,MahoPa00,QB,KC,IND,lots,1,0,0,0,0\n", CSV));

        assertThrows(NflverseUnavailableException.class, client::snapCounts);
    }

    @Test
    void snapCounts_fileWithOnlyAHeader_isEmpty() {
        nflverse.expect(requestTo(SNAPS_2026_URL)).andRespond(withSuccess(SNAPS_HEADER, CSV));

        assertTrue(client.snapCounts().isEmpty());
    }

    // ---------- Injury reports ----------

    private static final String INJURIES_2024_URL = BASE + "/injuries/injuries_2024.csv";
    private static final String INJURIES_2026_URL = BASE + "/injuries/injuries_2026.csv";
    // The 2024 file's columns, which end in date_modified. Newer files drop it and add season_type.
    private static final String INJURY_HEADER_2024 = "season,game_type,team,week,gsis_id,position,full_name,"
        + "first_name,last_name,report_primary_injury,report_secondary_injury,report_status,"
        + "practice_primary_injury,practice_secondary_injury,practice_status,date_modified\n";
    private static final String INJURY_HEADER_2026 = "season,season_type,game_type,team,week,gsis_id,position,"
        + "full_name,first_name,last_name,report_primary_injury,report_secondary_injury,report_status,"
        + "practice_primary_injury,practice_secondary_injury,practice_status\n";

    @Test
    void injuryReports_readsTheGameReport_withItsModifiedTime() {
        // Arrange
        nflverse.expect(requestTo(INJURIES_2024_URL)).andRespond(withSuccess(INJURY_HEADER_2024
            + "2024,REG,ARI,1,00-0039521,WR,Xavier Weaver,Xavier,Weaver,Oblique,Knee,Out,Oblique,,"
            + "Did Not Participate In Practice,2024-09-06T19:05:30Z\n"
            + "2024,SB,KC,22,00-0033873,QB,Patrick Mahomes,Patrick,Mahomes,Ankle,,Questionable,Ankle,,"
            + "Limited Participation in Practice,2025-02-07T19:00:00Z\n", CSV));

        // Act
        List<NflverseInjuryReport> reports = client.injuryReports(2024).orElseThrow();

        // Assert
        nflverse.verify();
        assertEquals(List.of(
            new NflverseInjuryReport("00-0039521", 2024, 1, "Oblique", "Knee", "Out",
                "Did Not Participate In Practice", "2024-09-06T19:05:30Z"),
            new NflverseInjuryReport("00-0033873", 2024, 22, "Ankle", null, "Questionable",
                "Limited Participation in Practice", "2025-02-07T19:00:00Z")), reports);
    }

    @Test
    void injuryReports_playerOnlyOnThePracticeReport_getsThePracticeInjury_andNoGameStatus() {
        // Arrange: the 2026 format, without date_modified.
        nflverse.expect(requestTo(INJURIES_2026_URL)).andRespond(withSuccess(INJURY_HEADER_2026
            + "2026,REG,REG,ARI,1,00-0034381,LB,Josh Sweat,Josh,Sweat,,,,Not injury related - resting,,"
            + "Did Not Participate In Practice\n", CSV));

        // Act
        List<NflverseInjuryReport> reports = client.injuryReports(2026).orElseThrow();

        // Assert
        assertEquals(List.of(new NflverseInjuryReport("00-0034381", 2026, 1, "Not injury related - resting",
            null, null, "Did Not Participate In Practice", null)), reports);
    }

    @Test
    void injuryReports_whitespaceOnlyValues_areNull() {
        // nflverse writes some empty practice statuses as a quoted line break and spaces.
        nflverse.expect(requestTo(INJURIES_2024_URL)).andRespond(withSuccess(INJURY_HEADER_2024
            + "2024,REG,HOU,15,00-0039359,TE,Cade Stover,Cade,Stover,Illness,,Out,,,\"\n    \","
            + "2024-12-15T14:17:06Z\n", CSV));

        NflverseInjuryReport report = client.injuryReports(2024).orElseThrow().get(0);

        assertEquals("Out", report.gameStatus());
        assertNull(report.practiceStatus());
    }

    @Test
    void injuryReports_rowWhoseWeekIsntANumber_isLeftOut() {
        nflverse.expect(requestTo(INJURIES_2026_URL)).andRespond(withSuccess(INJURY_HEADER_2026
            + "2026,REG,REG,ARI,NA,00-0034381,LB,Josh Sweat,Josh,Sweat,Knee,,Out,Knee,,Full Participation in Practice\n"
            + "2026,REG,REG,ARI,2,00-0034381,LB,Josh Sweat,Josh,Sweat,Knee,,Out,Knee,,Full Participation in Practice\n",
            CSV));

        List<NflverseInjuryReport> reports = client.injuryReports(2026).orElseThrow();

        assertEquals(1, reports.size());
        assertEquals(2, reports.get(0).week());
    }

    @Test
    void injuryReports_noFileForTheSeasonYet_isEmpty() {
        nflverse.expect(requestTo(INJURIES_2026_URL)).andRespond(withResourceNotFound());

        assertTrue(client.injuryReports(2026).isEmpty());
    }

    @Test
    void injuryReports_serverError_throws() {
        nflverse.expect(requestTo(INJURIES_2026_URL)).andRespond(withStatus(HttpStatus.BAD_GATEWAY));

        assertThrows(NflverseUnavailableException.class, () -> client.injuryReports(2026));
    }

    @Test
    void injuryReports_fileWithoutAColumnWeRead_throws() {
        // nflverse renamed report_status.
        nflverse.expect(requestTo(INJURIES_2026_URL)).andRespond(withSuccess(
            INJURY_HEADER_2026.replace("report_status", "game_status")
                + "2026,REG,REG,ARI,1,00-0034381,LB,Josh Sweat,Josh,Sweat,Knee,,Out,Knee,,Full Participation in Practice\n",
            CSV));

        assertThrows(NflverseUnavailableException.class, () -> client.injuryReports(2026));
    }
}
