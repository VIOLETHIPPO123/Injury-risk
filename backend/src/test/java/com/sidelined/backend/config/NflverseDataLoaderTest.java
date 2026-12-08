package com.sidelined.backend.config;

import com.sidelined.backend.exception.NflverseUnavailableException;
import com.sidelined.backend.repository.InjuryReportRepository;
import com.sidelined.backend.repository.JpaPlayerRepository;
import com.sidelined.backend.repository.JpaWorkloadRepository;
import com.sidelined.backend.service.AvailabilitySyncJob;
import com.sidelined.backend.service.InjuryReportSyncJob;
import com.sidelined.backend.service.PlayerSyncJob;
import com.sidelined.backend.service.WorkloadSyncJob;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class NflverseDataLoaderTest {

    private final JpaPlayerRepository playerRepository = mock(JpaPlayerRepository.class);
    private final JpaWorkloadRepository workloadRepository = mock(JpaWorkloadRepository.class);
    private final PlayerSyncJob playerSyncJob = mock(PlayerSyncJob.class);
    private final WorkloadSyncJob workloadSyncJob = mock(WorkloadSyncJob.class);
    private final InjuryReportRepository injuryReportRepository = mock(InjuryReportRepository.class);
    private final InjuryReportSyncJob injuryReportSyncJob = mock(InjuryReportSyncJob.class);
    private final AvailabilitySyncJob availabilitySyncJob = mock(AvailabilitySyncJob.class);
    private final NflverseDataLoader loader = new NflverseDataLoader(playerRepository, workloadRepository,
        playerSyncJob, workloadSyncJob, injuryReportRepository, injuryReportSyncJob, availabilitySyncJob);

    // By default the stored players have depth chart ranks and availabilities, as after any
    // run since DEV-111 and DEV-114.
    @org.junit.jupiter.api.BeforeEach
    void columnsAlreadyFilled() {
        when(playerRepository.existsByDepthRankIsNotNull()).thenReturn(true);
        when(playerRepository.existsByAvailabilityIsNotNull()).thenReturn(true);
    }

    @Test
    void emptyTables_runEverySync_playersFirst() {
        when(playerRepository.count()).thenReturn(0L);
        when(workloadRepository.count()).thenReturn(0L);
        when(injuryReportRepository.count()).thenReturn(0L);
        when(playerRepository.existsByAvailabilityIsNotNull()).thenReturn(false);

        loader.run(null);

        InOrder order = inOrder(playerSyncJob, workloadSyncJob, injuryReportSyncJob, availabilitySyncJob);
        order.verify(playerSyncJob).sync();
        order.verify(workloadSyncJob).sync();
        order.verify(injuryReportSyncJob).sync();
        order.verify(availabilitySyncJob).sync();
    }

    @Test
    void playersWithNoDepthChartRankYet_runThePlayerSyncOnce() {
        // The first start after upgrading to DEV-111: the new column is empty.
        when(playerRepository.count()).thenReturn(2052L);
        when(workloadRepository.count()).thenReturn(12000L);
        when(injuryReportRepository.count()).thenReturn(15000L);
        when(playerRepository.existsByDepthRankIsNotNull()).thenReturn(false);

        loader.run(null);

        verify(playerSyncJob).sync();
        verify(workloadSyncJob, never()).sync();
        verify(availabilitySyncJob, never()).sync();
    }

    @Test
    void playersWithNoAvailabilityYet_runTheAvailabilityJobOnce() {
        // The first start after upgrading to DEV-114.
        when(playerRepository.count()).thenReturn(2052L);
        when(workloadRepository.count()).thenReturn(12000L);
        when(injuryReportRepository.count()).thenReturn(15000L);
        when(playerRepository.existsByAvailabilityIsNotNull()).thenReturn(false);

        loader.run(null);

        verify(availabilitySyncJob).sync();
        verify(playerSyncJob, never()).sync();
    }

    @Test
    void irPlayersWithNoReserveStretchYet_runTheAvailabilityJobOnce() {
        // The first start after upgrading to DEV-113: the new columns are empty.
        when(playerRepository.count()).thenReturn(2052L);
        when(workloadRepository.count()).thenReturn(12000L);
        when(injuryReportRepository.count()).thenReturn(15000L);
        when(playerRepository.existsByAvailabilityIsNotNull()).thenReturn(true);
        when(playerRepository.existsByAvailabilityAndReserveSinceWeekIsNull("IR")).thenReturn(true);

        loader.run(null);

        verify(availabilitySyncJob).sync();
        verify(injuryReportSyncJob, never()).sync();
    }

    @Test
    void onlyTheInjuryReportTableEmpty_runsOnlyTheInjuryReportSync() {
        // The first start after upgrading to DEV-95.
        when(playerRepository.count()).thenReturn(2052L);
        when(workloadRepository.count()).thenReturn(12000L);
        when(injuryReportRepository.count()).thenReturn(0L);

        loader.run(null);

        verify(playerSyncJob, never()).sync();
        verify(workloadSyncJob, never()).sync();
        verify(injuryReportSyncJob).sync();
    }

    @Test
    void tablesWithRows_areLeftToTheWeeklyJob() {
        when(playerRepository.count()).thenReturn(2052L);
        when(workloadRepository.count()).thenReturn(12000L);
        when(injuryReportRepository.count()).thenReturn(15000L);

        loader.run(null);

        verify(playerSyncJob, never()).sync();
        verify(workloadSyncJob, never()).sync();
        verify(injuryReportSyncJob, never()).sync();
        verify(availabilitySyncJob, never()).sync();
    }

    @Test
    void playersStoredButNoSnapCounts_runsOnlyTheWorkloadSync() {
        // The first start after upgrading from before the workload table existed.
        when(playerRepository.count()).thenReturn(2052L);
        when(workloadRepository.count()).thenReturn(0L);

        loader.run(null);

        verify(playerSyncJob, never()).sync();
        verify(workloadSyncJob).sync();
    }

    @Test
    void nflverseDown_doesntStopTheAppStarting() {
        when(playerRepository.count()).thenReturn(0L);
        when(workloadRepository.count()).thenReturn(0L);
        when(playerSyncJob.sync()).thenThrow(new NflverseUnavailableException("down"));
        when(workloadSyncJob.sync()).thenThrow(new NflverseUnavailableException("down"));
        when(injuryReportSyncJob.sync()).thenThrow(new NflverseUnavailableException("down"));

        assertDoesNotThrow(() -> loader.run(null));
        verify(injuryReportSyncJob).sync();
    }
}
