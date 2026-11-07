package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "volet")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Volet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "projet_id", nullable = false)
    private Projet projet;

    @Column(nullable = false, length = 20)
    private String type; // 'CLIENT' or 'PARTENAIRE'

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "partenaire_id")
    private Utilisateur partenaire; // NULL if type == 'CLIENT'

    /** Nullable key used to enforce one active partner volet per project while retaining closed history. */
    @Column(name = "partenaire_actif_id")
    private Long partenaireActifId;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String statut = "ACTIF"; // 'ACTIF', 'FERME'

    @Column(name = "closed_at")
    private LocalDateTime closedAt;

    @OneToMany(mappedBy = "volet", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("ordre ASC")
    @Builder.Default
    private List<WorkflowEtape> etapes = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public void addEtape(WorkflowEtape etape) {
        if (etapes == null) {
            etapes = new ArrayList<>();
        }
        etapes.add(etape);
        etape.setVolet(this);
    }
}
