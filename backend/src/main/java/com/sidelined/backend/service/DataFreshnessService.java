package com.sidelined.backend.service;

import com.sidelined.backend.repository.InjuryReportRepository;
import com.sidelined.backend.repository.JpaWorkloadRepository;
import org.springframework.stereotype.Service;

// How current the app's data is: the latest week of snap counts and of injury reports stored.
// Each is null until its first load.
@Service
public class DataFreshnessService {

    public record DataFreshness(Integer snapsSeason, Integer snapsWeek, Integer injurySeason, Integer injuryWeek) {
    }

    private final JpaWorkloadRepository workloadRepository;
    private final InjuryReportRepository injuryReportRepository;

    public DataFreshnessService(JpaWorkloadRepository workloadRepository,
                                InjuryReportRepository injuryReportRepository) {
        this.workloadRepository = workloadRepository;
        this.injuryReportRepository = injuryReportRepository;
    }

    public DataFreshness current() {
        Integer snapsSeason = workloadRepository.latestSeason();
        Integer snapsWeek = snapsSeason == null ? null : workloadRepository.latestWeek(snapsSeason);
        return injuryReportRepository.findFirstByOrderBySeasonDescWeekDesc()
            .map(report -> new DataFreshness(snapsSeason, snapsWeek, report.getSeason(), report.getWeek()))
            .orElse(new DataFreshness(snapsSeason, snapsWeek, null, null));
    }
}
