package com.sidelined.backend.controller;

import com.sidelined.backend.model.InjuryReport;
import com.sidelined.backend.model.NflTeam;
import com.sidelined.backend.model.Player;
import com.sidelined.backend.model.Position;
import com.sidelined.backend.model.Workload;
import com.sidelined.backend.model.WorkloadEntry;
import com.sidelined.backend.repository.InjuryReportRepository;
import com.sidelined.backend.repository.JpaPlayerRepository;
import com.sidelined.backend.repository.JpaWorkloadRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// GET /data-freshness over HTTP, with no token, against the H2 database.
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class DataFreshnessTest {

    @Autowired private MockMvc mvc;
    @Autowired private JpaPlayerRepository playerRepository;
    @Autowired private JpaWorkloadRepository workloadRepository;
    @Autowired private InjuryReportRepository injuryReportRepository;

    @Test
    void isPublic_andGivesTheLatestSnapWeekAndInjuryReportWeek() throws Exception {
        Player player = playerRepository.save(new Player(null, "Fresh Test", NflTeam.KC, Position.QB, new Workload(0, 0)));
        workloadRepository.save(new WorkloadEntry(player, 2025, 17, 60));
        workloadRepository.save(new WorkloadEntry(player, 2026, 11, 60));
        workloadRepository.save(new WorkloadEntry(player, 2026, 12, 0));
        injuryReportRepository.save(new InjuryReport(player, 2026, 13, "Knee", null, "Out", null));

        mvc.perform(get("/data-freshness"))
            .andExpect(status().isOk())
            .andExpect(content().json("{\"snapsSeason\":2026,\"snapsWeek\":12,\"injurySeason\":2026,\"injuryWeek\":13}", true));
    }
}
