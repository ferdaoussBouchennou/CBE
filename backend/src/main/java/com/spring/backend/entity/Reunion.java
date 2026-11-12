package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "reunion")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Reunion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "projet_id")
    private Projet projet;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "demande_id")
    private DemandeProjet demande;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "entreprise_id")
    private Entreprise entreprise;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "volet_id")
    private Volet volet;

    @Column(nullable = false, length = 255)
    private String titre;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "date_debut", nullable = false)
    private LocalDateTime dateDebut;

    @Column(name = "date_fin")
    private LocalDateTime dateFin;

    @Column(name = "time_zone", length = 64)
    private String timeZone;

    @Column(name = "lien_visio", length = 500)
    private String lienVisio;

    @Column(name = "lieu_nom", length = 255)
    private String lieuNom;

    @Column(name = "lieu_adresse", length = 255)
    private String lieuAdresse;

    @Column(name = "lieu_ville", length = 100)
    private String lieuVille;

    @Column(name = "lieu_complement", length = 255)
    private String lieuComplement;

    @Column(name = "lieu_latitude")
    private Double lieuLatitude;

    @Column(name = "lieu_longitude")
    private Double lieuLongitude;

    @Column(name = "lieu_modifie_at")
    private LocalDateTime lieuModifieAt;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String statut = "PLANIFIEE"; // PLANIFIEE, CLOTUREE, ANNULEE

    @Column(length = 30)
    @Builder.Default
    private String type = "EN_LIGNE"; // EN_LIGNE, PRESENTIEL

    @Column(name = "rappel_envoye", nullable = false)
    @Builder.Default
    private Boolean rappelEnvoye = false;

    @Column(name = "rappel_participants_migres", nullable = false)
    @Builder.Default
    private Boolean rappelParticipantsMigres = false;

    @Column(name = "rappel_minutes", nullable = false)
    @Builder.Default
    private Integer rappelMinutes = 60; // Par défaut 60 minutes avant

    @Column(name = "compte_rendu", columnDefinition = "TEXT")
    private String compteRendu;

    @Column(name = "motif_annulation", columnDefinition = "TEXT")
    private String motifAnnulation;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "auteur_id", nullable = false)
    private Utilisateur auteur;

    @OneToMany(mappedBy = "reunion", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<ReunionParticipant> participants = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
