package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

/**
 * Fil d'actualité immuable d'un sujet d'échange (message ou action de workflow).
 * Aucune mise à jour : l'historique visuel n'est jamais réécrit.
 */
@Entity
@Table(name = "echange_evenement")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EchangeEvenement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sujet_id", nullable = false)
    private WorkflowEtape sujet;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "volet_id", nullable = false)
    private Volet volet;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "projet_id", nullable = false)
    private Projet projet;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "auteur_id", nullable = false)
    private Utilisateur auteur;

    /**
     * MESSAGE, DOCUMENT_DEPOSE, SUJET_CREE, SOUMIS_VALIDATION, VALIDE, REOUVERTURE
     */
    @Column(nullable = false, length = 50)
    private String type;

    @Column(columnDefinition = "TEXT")
    private String contenu;

    @Column(name = "document_id")
    private Long documentId;

    @Column(name = "statut_apres", length = 50)
    private String statutApres;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
