package com.spring.backend.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;
import com.spring.backend.dto.project.ProjectAssociationDto;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ClientResponseDto {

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
    private Long entrepriseId;
    private Integer nbProjets;
    private List<ProjectAssociationDto> projets;
    private Long createdBy;
    private LocalDateTime mdpTempExpireAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

}
