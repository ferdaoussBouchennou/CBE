package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(
        name = "projet",
        uniqueConstraints = @UniqueConstraint(name = "uq_projet_entreprise_code", columnNames = {"entreprise_id", "code"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Projet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "entreprise_id", nullable = false)
    private Entreprise entreprise;

    /** Legacy primary manager column retained to migrate existing data and old clients. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "manager_id")
    private Utilisateur manager;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "projet_manager",
            joinColumns = @JoinColumn(name = "projet_id", columnDefinition = "BIGINT UNSIGNED",
                    foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT)),
            inverseJoinColumns = @JoinColumn(name = "manager_id", columnDefinition = "BIGINT UNSIGNED",
                    foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT)),
            foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT),
            inverseForeignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    @Builder.Default
    private List<Utilisateur> managers = new ArrayList<>();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "client_id", nullable = false)
    private Utilisateur client;

    @Column(name = "modele_id")
    private Long modeleId;

    @Column(nullable = false, length = 255)
    private String nom;

    @Column(length = 50)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String statut = "ACTIF";

    @Column(name = "date_debut")
    private LocalDate dateDebut;

    @Column(name = "date_fin")
    private LocalDate dateFin;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by", nullable = false)
    private Utilisateur createdBy;

    @OneToMany(mappedBy = "projet", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<Volet> volets = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public void addVolet(Volet volet) {
        if (volets == null) {
            volets = new ArrayList<>();
        }
        volets.add(volet);
        volet.setProjet(this);
    }

    public boolean hasManager(Long managerId) {
        if (managerId == null) return false;
        boolean assignedInCurrentRelation = managers != null && managers.stream()
                .anyMatch(assigned -> assigned != null && managerId.equals(assigned.getId()));
        return assignedInCurrentRelation || (manager != null && managerId.equals(manager.getId()));
    }
}
