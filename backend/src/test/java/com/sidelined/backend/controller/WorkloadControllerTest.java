package com.sidelined.backend.controller;

import com.sidelined.backend.model.NflTeam;
import com.sidelined.backend.model.Player;
import com.sidelined.backend.model.Position;
import com.sidelined.backend.model.Workload;
import com.sidelined.backend.model.WorkloadEntry;
import com.sidelined.backend.repository.PlayerRepository;
import com.sidelined.backend.repository.WorkloadRepository;
import com.sidelined.backend.service.WorkloadService;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.util.List;

import static org.hamcrest.Matchers.contains;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// The JSON the front end reads: one entry per game in week order, no entry for a bye.
class WorkloadControllerTest {

    private final PlayerRepository playerRepository = mock(PlayerRepository.class);
    private final WorkloadRepository workloadRepository = mock(WorkloadRepository.class);
    private final MockMvc mvc = MockMvcBuilders
        .standaloneSetup(new WorkloadController(new WorkloadService(workloadRepository, playerRepository)))
        .setControllerAdvice(new ApiExceptionHandler())
        .build();

    // The one stored player: Jacoby Brissett (id 1). He played weeks 2 and 4, had a bye in
    // week 3 and missed week 5 (stored with 0 snaps).
    WorkloadControllerTest() {
        Player brissett = new Player(1L, "Jacoby Brissett", NflTeam.ARI, Position.QB, new Workload(0, 0));
        when(playerRepository.existsById(1L)).thenReturn(true);
        when(workloadRepository.findByPlayerId(1L)).thenReturn(List.of(
            new WorkloadEntry(brissett, 2026, 2, 61),
            new WorkloadEntry(brissett, 2026, 4, 64),
            new WorkloadEntry(brissett, 2026, 5, 0)));
    }

    @Test
    void knownPlayer_returnsEveryWeekFromHisFirstGame_labelledPlayedMissedOrBye() throws Exception {
        mvc.perform(get("/players/1/workload"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(4))
            .andExpect(jsonPath("$[*].week").value(contains(2, 3, 4, 5)))
            .andExpect(jsonPath("$[*].type").value(contains("PLAYED", "BYE", "PLAYED", "MISSED")));
    }

    @Test
    void json_isPlayerIdWeekSnapsAndType_withNoSnapsForABye() throws Exception {
        // Strict: no id, season or player, though the table has them.
        mvc.perform(get("/players/1/workload"))
            .andExpect(content().json("[{\"playerId\":1,\"week\":2,\"snaps\":61,\"type\":\"PLAYED\"},"
                + "{\"playerId\":1,\"week\":3,\"snaps\":null,\"type\":\"BYE\"},"
                + "{\"playerId\":1,\"week\":4,\"snaps\":64,\"type\":\"PLAYED\"},"
                + "{\"playerId\":1,\"week\":5,\"snaps\":0,\"type\":\"MISSED\"}]", true));
    }

    @Test
    void unknownPlayer_returns404() throws Exception {
        mvc.perform(get("/players/9999/workload"))
            .andExpect(status().isNotFound());
    }
}
