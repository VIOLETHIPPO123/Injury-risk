package com.sidelined.backend.repository;

import com.sidelined.backend.model.AdminAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

// The admin_audit_log table. Only written to; nothing in the app changes or deletes a row.
public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long> {

    List<AdminAuditLog> findByProfileId(String profileId);
}
