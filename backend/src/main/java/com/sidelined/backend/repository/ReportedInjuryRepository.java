package com.sidelined.backend.repository;

import com.sidelined.backend.model.Availability;
import com.sidelined.backend.model.Injury;
import com.sidelined.backend.model.InjuryHistory;
import com.sidelined.backend.model.InjuryReport;
import com.sidelined.backend.model.InjuryStatus;
import org.springframework.stereotype.Repository;
import java.util.List;

// Injuries worked out, on each request, from the player's rows in injury_reports (filled daily
// by InjuryReportSyncJob). The rules are in InjuryHistory. Whether the player is on injured
// reserve comes from his availability (AvailabilitySyncJob).
@Repository
public class ReportedInjuryRepository implements InjuryRepository {

    private final InjuryReportRepository injuryReportRepository;
    private final JpaPlayerRepository playerRepository;

    public ReportedInjuryRepository(InjuryReportRepository injuryReportRepository,
                                    JpaPlayerRepository playerRepository) {
        this.injuryReportRepository = injuryReportRepository;
        this.playerRepository = playerRepository;
    }

    @Override
    public List<Injury> findByPlayerId(Long playerId) {
        List<InjuryReport> reports = injuryReportRepository.findByPlayer_Id(playerId);
        if (reports.isEmpty()) {
            return List.of();
        }
        InjuryHistory.ReportWeek current = injuryReportRepository.findFirstByOrderBySeasonDescWeekDesc()
            .map(latest -> new InjuryHistory.ReportWeek(latest.getSeason(), latest.getWeek()))
            .orElse(null);
        boolean onReserve = playerRepository.findById(playerId)
            .map(player -> player.getAvailability() == Availability.IR)
            .orElse(false);
        return InjuryHistory.of(playerId, reports, current, onReserve);
    }

    @Override
    public boolean hasActiveInjury(Long playerId) {
        return findByPlayerId(playerId).stream().anyMatch(injury -> injury.status() == InjuryStatus.ACTIVE);
    }
}
