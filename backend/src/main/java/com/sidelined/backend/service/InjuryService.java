package com.sidelined.backend.service;

import com.sidelined.backend.exception.PlayerNotFoundException;
import com.sidelined.backend.model.Injury;
import com.sidelined.backend.model.InjuryHistory;
import com.sidelined.backend.repository.InjuryReportRepository;
import com.sidelined.backend.repository.InjuryRepository;
import com.sidelined.backend.repository.PlayerRepository;
import org.springframework.stereotype.Service;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
public class InjuryService {

    // Newest first: the latest season, then the latest week within it.
    private static final Comparator<Injury> NEWEST_FIRST = Comparator
        .comparingInt(Injury::season).thenComparingInt(Injury::week).reversed();

    private final InjuryRepository injuryRepository;
    private final PlayerRepository playerRepository;
    private final InjuryReportRepository injuryReportRepository;

    public InjuryService(InjuryRepository injuryRepository, PlayerRepository playerRepository,
                         InjuryReportRepository injuryReportRepository) {
        this.injuryRepository = injuryRepository;
        this.playerRepository = playerRepository;
        this.injuryReportRepository = injuryReportRepository;
    }

    // The week of the newest injury report stored, which is what every injury status and
    // availability goes by. Empty before the first load.
    public Optional<InjuryHistory.ReportWeek> latestReport() {
        return injuryReportRepository.findFirstByOrderBySeasonDescWeekDesc()
            .map(report -> new InjuryHistory.ReportWeek(report.getSeason(), report.getWeek()));
    }

    // An unknown player is a 404 (via ApiExceptionHandler); a known player with no injuries
    // is an empty list.
    public List<Injury> getInjuries(Long playerId) {
        if (!playerRepository.existsById(playerId)) {
            throw new PlayerNotFoundException(playerId);
        }
        return injuryRepository.findByPlayerId(playerId).stream().sorted(NEWEST_FIRST).toList();
    }
}
