package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "demande_projet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DemandeProjet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "entreprise_id", nullable = false)
    private Entreprise entreprise;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "client_id", nullable = false)
    private Utilisateur client;

    @Column(nullable = false, length = 255)
    private String titre;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(length = 80)
    private String besoin;

    @Column(name = "echeance_souhaitee")
    private LocalDate echeanceSouhaitee;

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String statut = "EN_ATTENTE";

    /** NOUVEAU_PROJET (défaut) ou EVOLUTION : une évolution est rattachée à un projet existant. */
    @Column(length = 30)
    @Builder.Default
    private String type = "NOUVEAU_PROJET";

    /** Projet concerné par la demande (uniquement pour le type EVOLUTION). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "projet_id")
    private Projet projet;

    /** Projet issu de la conversion de cette demande (uniquement pour le type NOUVEAU_PROJET converti). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "projet_cree_id")
    private Projet projetCree;

    /** Association historique conservée pour les demandes converties avant le retrait de cette action. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tache_creee_id")
    private Tache tacheCreee;

    @Column(columnDefinition = "TEXT")
    private String commentaire;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
