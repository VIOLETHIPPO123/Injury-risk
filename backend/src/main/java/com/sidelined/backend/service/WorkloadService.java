package com.sidelined.backend.service;

import com.sidelined.backend.exception.PlayerNotFoundException;
import com.sidelined.backend.model.WorkloadWeek;
import com.sidelined.backend.repository.PlayerRepository;
import com.sidelined.backend.repository.WorkloadRepository;
import org.springframework.stereotype.Service;
import java.util.List;

@Service
public class WorkloadService {

    private final WorkloadRepository workloadRepository;
    private final PlayerRepository playerRepository;

    public WorkloadService(WorkloadRepository workloadRepository, PlayerRepository playerRepository) {
        this.workloadRepository = workloadRepository;
        this.playerRepository = playerRepository;
    }

    // Every week of the player's season from his first game on, each PLAYED, MISSED or BYE (see
    // WorkloadWeek). An unknown player is a 404 (via ApiExceptionHandler).
    public List<WorkloadWeek> getWorkload(Long playerId) {
        if (!playerRepository.existsById(playerId)) {
            throw new PlayerNotFoundException(playerId);
        }
        return WorkloadWeek.of(playerId, workloadRepository.findByPlayerId(playerId));
    }
}
