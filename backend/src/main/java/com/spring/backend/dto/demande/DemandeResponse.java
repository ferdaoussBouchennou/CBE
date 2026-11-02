package com.spring.backend.dto.demande;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DemandeResponse {

    private Long id;
    private String titre;
    private String description;
    private String besoin;
    private LocalDate echeanceSouhaitee;
    private String statut;
    private String commentaire;

    private Long clientId;
    private String clientNom;
    private String clientEmail;
    private String clientEntreprise;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
