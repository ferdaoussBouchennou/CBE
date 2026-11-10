package com.spring.backend.dto.project;
import lombok.*;
import java.time.LocalDateTime;
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class TachePieceJointeResponse {
    private Long id; private String nom; private Long taille; private String typeMime;
    private Long auteurId; private String auteurNom; private LocalDateTime createdAt; private Long commentaireId;
}
