package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import java.time.LocalDateTime;

@Entity
@Table(name = "dossier_cloture")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DossierCloture {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @OneToOne(fetch = FetchType.LAZY) @JoinColumn(name = "projet_id", nullable = false, unique = true) private Projet projet;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "cree_par", nullable = false) private Utilisateur creePar;
    @Column(name = "contenu_json", nullable = false, columnDefinition = "LONGTEXT") private String contenuJson;
    @CreationTimestamp @Column(name = "created_at", nullable = false, updatable = false) private LocalDateTime createdAt;
}
