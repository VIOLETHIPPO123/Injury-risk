package com.sidelined.backend.controller;

import com.sidelined.backend.model.WorkloadWeek;
import com.sidelined.backend.service.WorkloadService;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
public class WorkloadController {

    private final WorkloadService workloadService;

    public WorkloadController(WorkloadService workloadService) {
        this.workloadService = workloadService;
    }

    // A player's season week by week, from his first game: [{ playerId, week, snaps, type }],
    // type PLAYED, MISSED (0 snaps) or BYE (snaps null).
    @GetMapping("/players/{playerId}/workload")
    public List<WorkloadWeek> getWorkload(@PathVariable Long playerId) {
        return workloadService.getWorkload(playerId);
    }
}
