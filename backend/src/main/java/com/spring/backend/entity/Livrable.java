package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "livrable")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Livrable {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "projet_id", nullable = false) private Projet projet;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "volet_id", nullable = false) private Volet volet;
    @Column(nullable = false, length = 255) private String titre;
    @Column(columnDefinition = "TEXT") private String description;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "created_by", nullable = false) private Utilisateur createdBy;
    @Column(nullable = false, length = 40) @Builder.Default private String statut = "EN_ATTENTE";
    @OneToMany(mappedBy = "livrable", cascade = CascadeType.ALL, orphanRemoval = true) @OrderBy("numero ASC") @Builder.Default private List<LivrableVersion> versions = new ArrayList<>();
    @CreationTimestamp @Column(name = "created_at", nullable = false, updatable = false) private LocalDateTime createdAt;
    @UpdateTimestamp @Column(name = "updated_at", nullable = false) private LocalDateTime updatedAt;
}
