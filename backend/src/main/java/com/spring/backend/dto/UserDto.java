package com.spring.backend.dto;

import lombok.*;
import java.time.LocalDateTime;
import java.util.Map;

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
    private String adresseEntreprise;
    private LocalDateTime derniereConnexion;
    private LocalDateTime passwordChangedAt;
    private Map<String, Boolean> preferencesNotifications;
}
