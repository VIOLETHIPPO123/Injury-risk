package com.sidelined.backend.repository;

import com.sidelined.backend.model.Availability;
import com.sidelined.backend.model.Injury;
import com.sidelined.backend.model.InjuryHistory;
import com.sidelined.backend.model.InjuryReport;
import com.sidelined.backend.model.InjuryStatus;
import com.sidelined.backend.model.Player;
import org.springframework.stereotype.Repository;
import java.util.List;

// Injuries worked out, on each request, from the player's rows in injury_reports (filled daily
// by InjuryReportSyncJob). The rules are in InjuryHistory. Whether the player is on injured
// reserve, and since when, comes from the player (AvailabilitySyncJob).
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
        // A player on IR with no reports at all still gets his unreported injury.
        List<InjuryReport> reports = injuryReportRepository.findByPlayer_Id(playerId);
        InjuryHistory.ReportWeek current = injuryReportRepository.findFirstByOrderBySeasonDescWeekDesc()
            .map(latest -> new InjuryHistory.ReportWeek(latest.getSeason(), latest.getWeek()))
            .orElse(null);
        InjuryHistory.Reserve reserve = playerRepository.findById(playerId)
            .filter(player -> player.getAvailability() == Availability.IR)
            .map(Player::getReserve)
            .orElse(null);
        return InjuryHistory.of(playerId, reports, current, reserve);
    }

    @Override
    public boolean hasActiveInjury(Long playerId) {
        return findByPlayerId(playerId).stream().anyMatch(injury -> injury.status() == InjuryStatus.ACTIVE);
    }
}
