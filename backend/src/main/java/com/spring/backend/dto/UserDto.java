package com.spring.backend.dto;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserDto {
    private Integer id;
    private String email;
    private String nom;
    private String prenom;
    private String role;
    private String profil;
    private Integer entrepriseId;
    private String nomEntreprise;
}
