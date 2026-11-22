package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

/** A workflow snapshot belonging to exactly one project volet. */
@Entity
@Table(name = "workflow_instance", uniqueConstraints =
        @UniqueConstraint(name = "uq_workflow_active_volet", columnNames = "active_volet_id"))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class WorkflowInstance {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(columnDefinition = "BIGINT UNSIGNED")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "volet_id", nullable = false, columnDefinition = "BIGINT UNSIGNED",
            foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    private Volet volet;

    @Column(name = "modele_id")
    private Long modeleId;

    @Column(nullable = false, length = 255)
    private String nom;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String statut = "ACTIF";

    /** Non-null only while active; unique to enforce at most one active instance per volet. */
    @Column(name = "active_volet_id")
    private Long activeVoletId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by", foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    private Utilisateur createdBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Column(name = "closed_at")
    private LocalDateTime closedAt;
}
