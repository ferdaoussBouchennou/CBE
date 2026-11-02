package com.spring.backend.dto;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserDto {
    private Long id;
    private String email;
    private String nom;
    private String prenom;
    private String role;
    private String profil;
    private String telephone;
    private String raisonSociale;
    private Long entrepriseId;
    private String nomEntreprise;
}
