package com.sidelined.backend.controller;

import com.sidelined.backend.service.DataFreshnessService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DataFreshnessController {

    private final DataFreshnessService dataFreshnessService;

    public DataFreshnessController(DataFreshnessService dataFreshnessService) {
        this.dataFreshnessService = dataFreshnessService;
    }

    // { snapsSeason, snapsWeek, injurySeason, injuryWeek }: the latest week of each the app has,
    // so every page can say how current its numbers are. Public.
    @GetMapping("/data-freshness")
    public DataFreshnessService.DataFreshness getFreshness() {
        return dataFreshnessService.current();
    }
}
