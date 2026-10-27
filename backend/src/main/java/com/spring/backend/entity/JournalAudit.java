package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "journal_audit")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class JournalAudit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "entreprise_id")
    private Long entrepriseId;

    @Column(name = "utilisateur_id")
    private Long utilisateurId;

    @Column(name = "projet_id")
    private Long projetId;

    @Column(name = "volet_id")
    private Long voletId;

    @Column(nullable = false, length = 100)
    private String action;

    @Column(name = "entite_type", length = 100)
    private String entiteType;

    @Column(name = "entite_id")
    private Long entiteId;

    @Column(columnDefinition = "TEXT")
    private String details;

    @Column(length = 45)
    private String ip;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
