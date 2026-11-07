package com.spring.backend.dto.manager;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;
import com.spring.backend.dto.project.ProjectAssociationDto;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ManagerResponse {
    private Long id;
    private String email;
    private String nom;
    private String prenom;
    private String telephone;
    private String role;
    private String profil;
    private Boolean actif;
    private Boolean mustChangePassword;
    private String statut; // "Actif", "Inactif", "Invitation envoyée"
    private Boolean invitationEnvoyee;

    private Integer nbProjets;
    private List<String> projets;
    private List<Long> projetIds;
    private List<ProjectAssociationDto> projetsAssocies;

    private Long projetId;
    private String projetNom;
    private String responsable;
    private String description;
    private String dateEcheance;
    private String priorite;

    private Long entrepriseId;
    private String entrepriseNom;
    private Long createdBy;
    private LocalDateTime mdpTempExpireAt;
    private LocalDateTime derniereConnexion;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

}
