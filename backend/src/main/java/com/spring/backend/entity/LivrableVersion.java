package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import java.time.LocalDateTime;

@Entity
@Table(name = "livrable_version", uniqueConstraints = @UniqueConstraint(columnNames = {"livrable_id", "numero"}))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class LivrableVersion {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "livrable_id", nullable = false) private Livrable livrable;
    @Column(nullable = false) private Integer numero;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "document_id", nullable = false) private Document document;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "soumis_par", nullable = false) private Utilisateur soumisPar;
    @Column(name = "commentaire_soumission", columnDefinition = "TEXT") private String commentaireSoumission;
    @Column(nullable = false, length = 40) @Builder.Default private String statut = "EN_ATTENTE";
    @Column(name = "commentaire_reponse", columnDefinition = "TEXT") private String commentaireReponse;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "repondu_par") private Utilisateur reponduPar;
    @Column(name = "repondu_le") private LocalDateTime reponduLe;
    @CreationTimestamp @Column(name = "created_at", nullable = false, updatable = false) private LocalDateTime createdAt;
}
