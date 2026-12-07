package com.sidelined.backend.controller;

import com.sidelined.backend.model.Injury;
import com.sidelined.backend.model.InjuryHistory;
import org.springframework.http.ResponseEntity;
import com.sidelined.backend.service.InjuryService;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
public class InjuryController {

    private final InjuryService injuryService;

    public InjuryController(InjuryService injuryService) {
        this.injuryService = injuryService;
    }

    // The newest injury report's week, { "season": 2026, "week": 13 }, so the app can say how
    // current its injury data is. 204 before any report is stored.
    @GetMapping("/injuries/latest-report")
    public ResponseEntity<InjuryHistory.ReportWeek> getLatestReport() {
        return injuryService.latestReport().map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
    }

    // A player's injury history, newest first.
    @GetMapping("/players/{playerId}/injuries")
    public List<Injury> getInjuries(@PathVariable Long playerId) {
        return injuryService.getInjuries(playerId);
    }
}
