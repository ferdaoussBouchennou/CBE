package com.spring.backend.dto.partner;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreatePartnerRequest {

    @NotBlank(message = "L'adresse email est obligatoire")
    @Email(message = "Format d'adresse email invalide")
    private String email;

    @NotBlank(message = "Le nom est obligatoire")
    @Size(max = 100, message = "Le nom ne doit pas dépasser 100 caractères")
    private String nom;

    @NotBlank(message = "Le prénom est obligatoire")
    @Size(max = 100, message = "Le prénom ne doit pas dépasser 100 caractères")
    private String prenom;

    @Size(max = 30, message = "Le téléphone ne doit pas dépasser 30 caractères")
    private String telephone;

    @NotBlank(message = "La raison sociale ou nom de structure est obligatoire pour un partenaire")
    @Size(max = 255, message = "La raison sociale ne doit pas dépasser 255 caractères")
    private String raisonSociale;

    /**
     * Mot de passe temporaire optionnel.
     * S'il n'est pas fourni, le système en génère un aléatoire sécurisé.
     */
    private String motDePasse;

    /** Projet dont le volet partenaire sera assigné (optionnel). */
    private Long projetId;
}
