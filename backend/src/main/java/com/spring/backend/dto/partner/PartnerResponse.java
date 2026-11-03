package com.spring.backend.dto.partner;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.*;

import java.time.LocalDateTime;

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
    private Integer nbProjets;
    private Long entrepriseId;
    private Long createdBy;
    private LocalDateTime mdpTempExpireAt;
    private LocalDateTime derniereConnexion;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    /**
     * Mot de passe temporaire en clair retourné uniquement lors de la création
     * ou de la réinitialisation pour affichage immédiat à l'Admin.
     */
    private String tempPassword;
}
