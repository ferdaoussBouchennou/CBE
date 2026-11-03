package com.spring.backend.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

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
    private Long entrepriseId;
    private Integer nbProjets;
    private Long createdBy;
    private LocalDateTime mdpTempExpireAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    // Présent uniquement lors de la création ou réinitialisation (transmis par l'Admin au client - RG-07)
    private String tempPassword;
}
