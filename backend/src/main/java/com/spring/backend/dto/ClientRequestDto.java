package com.spring.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ClientRequestDto {

    @NotBlank(message = "Le nom du contact est obligatoire.")
    @Size(max = 100, message = "Le nom ne doit pas dépasser 100 caractères.")
    private String nom;

    @NotBlank(message = "Le prénom du contact est obligatoire.")
    @Size(max = 100, message = "Le prénom ne doit pas dépasser 100 caractères.")
    private String prenom;

    @NotBlank(message = "L'adresse email est obligatoire.")
    @Email(message = "L'adresse email est invalide.")
    @Size(max = 255, message = "L'email ne doit pas dépasser 255 caractères.")
    private String email;

    @NotBlank(message = "La raison sociale est obligatoire pour un client.")
    @Size(max = 255, message = "La raison sociale ne doit pas dépasser 255 caractères.")
    private String raisonSociale;

    @Size(max = 30, message = "Le numéro de téléphone ne doit pas dépasser 30 caractères.")
    private String telephone;

    // Optionnel : si non renseigné, un mot de passe temporaire sera généré automatiquement
    private String motDePasse;

    /** Projet à assigner au client (optionnel). */
    private Long projetId;
}
