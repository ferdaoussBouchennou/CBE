package com.spring.backend.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RegisterRequest {

    // Entreprise
    @NotBlank(message = "Le nom de l'entreprise est obligatoire")
    @JsonAlias({"nomEntreprise", "companyName", "entrepriseNom"})
    private String nomEntreprise;

    private String secteur;

    private String taille;

    private String pays;

    private String adresse;

    // Utilisateur Admin
    @NotBlank(message = "Le prénom est obligatoire")
    private String prenom;

    @NotBlank(message = "Le nom est obligatoire")
    private String nom;

    @NotBlank(message = "L'adresse email est obligatoire")
    @Email(message = "Format d'email invalide")
    private String email;

    @NotBlank(message = "Le mot de passe est obligatoire")
    @Size(min = 6, message = "Le mot de passe doit contenir au moins 6 caractères")
    @JsonAlias({"motDePasse", "password"})
    private String motDePasse;

    private String telephone;
}
