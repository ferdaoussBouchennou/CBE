package com.spring.backend.dto.partner;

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
public class PartnerResponse {
    private Long id;
    private String email;
    private String nom;
    private String prenom;
    private String telephone;
    private String raisonSociale;
    private String role;
    private Boolean actif;
    private Boolean mustChangePassword;
    private String statut;
    private Boolean invitationEnvoyee;
    private Integer nbProjets;
    private List<ProjectAssociationDto> projets;
    private Long entrepriseId;
    private Long createdBy;
    private LocalDateTime mdpTempExpireAt;
    private LocalDateTime derniereConnexion;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

}
