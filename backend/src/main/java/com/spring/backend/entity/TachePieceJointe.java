package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import java.time.LocalDateTime;

@Entity @Table(name="tache_piece_jointe") @Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class TachePieceJointe {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="tache_id", nullable=false) private Tache tache;
    @Column(name="commentaire_id") private Long commentaireId;
    @Column(name="nom_original", nullable=false, length=255) private String nomOriginal;
    @Column(name="chemin_stockage", nullable=false, length=1000) private String cheminStockage;
    @Column(name="type_mime", length=150) private String typeMime;
    @Column(nullable=false) private Long taille;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="uploaded_by", nullable=false) private Utilisateur uploadedBy;
    @CreationTimestamp @Column(name="created_at", nullable=false, updatable=false) private LocalDateTime createdAt;
}
