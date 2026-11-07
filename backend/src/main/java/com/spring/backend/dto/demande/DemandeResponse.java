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
    private String type;
    private String commentaire;

    /** Projet issu de la conversion (null tant que la demande n'est pas convertie). */
    private Long projetCreeId;
    private String projetCreeNom;
    private String projetCreeCode;

    /** Projet concerné par la demande (renseigné pour le type EVOLUTION). */
    private Long projetId;
    private String projetNom;
    private String projetCode;

    /** Tâche issue de la conversion d'une évolution en tâche (statut CONVERTIE_EN_TACHE). */
    private Long tacheCreeeId;
    private String tacheCreeeTitre;

    private Long reunionId;
    private String reunionTitre;
    private LocalDateTime reunionDateDebut;
    private LocalDateTime reunionDateFin;
    private String reunionLien;
    private String reunionType;

    private Long clientId;
    private String clientNom;
    private String clientEmail;
    private String clientEntreprise;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
