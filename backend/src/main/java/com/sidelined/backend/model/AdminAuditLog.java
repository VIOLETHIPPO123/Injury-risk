package com.sidelined.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

// One thing an admin did that can't be undone, kept for the record: who did it, to whose data,
// when, and how much it removed. Written in the same transaction as the change itself.
@Entity
@Table(name = "admin_audit_log")
public class AdminAuditLog {

    public static final String DELETE_ROSTER = "DELETE_ROSTER";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // The admin's Supabase user id.
    @Column(name = "admin_id", nullable = false)
    private String adminId;

    // The user whose data it was.
    @Column(name = "profile_id", nullable = false)
    private String profileId;

    @Column(nullable = false, length = 32)
    private String action;

    @Column(name = "entries_deleted", nullable = false)
    private int entriesDeleted;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    // For JPA.
    protected AdminAuditLog() {
    }

    public AdminAuditLog(String adminId, String profileId, String action, int entriesDeleted, Instant createdAt) {
        this.adminId = adminId;
        this.profileId = profileId;
        this.action = action;
        this.entriesDeleted = entriesDeleted;
        this.createdAt = createdAt;
    }

    public Long getId()            { return id; }
    public String getAdminId()     { return adminId; }
    public String getProfileId()   { return profileId; }
    public String getAction()      { return action; }
    public int getEntriesDeleted() { return entriesDeleted; }
    public Instant getCreatedAt()  { return createdAt; }
}
