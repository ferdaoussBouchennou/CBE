package com.spring.backend.dto.manager;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateManagerRequest {

    /**
     * Intitulé complet ou nom du manager (issu du champ Intitulé de la maquette).
     * S'il est fourni sans nom/prénom séparés, il sera découpé en prénom et nom.
     */
    private String intitule;

    @Size(max = 100, message = "Le nom ne doit pas dépasser 100 caractères")
    private String nom;

    @Size(max = 100, message = "Le prénom ne doit pas dépasser 100 caractères")
    private String prenom;

    @NotBlank(message = "L'adresse email est obligatoire")
    @Email(message = "Format d'adresse email invalide")
    private String email;

    @Size(max = 30, message = "Le téléphone ne doit pas dépasser 30 caractères")
    private String telephone;

    /**
     * Mot de passe temporaire optionnel.
     * S'il n'est pas fourni, le système en génère un aléatoire sécurisé.
     */
    private String motDePasse;

    /**
     * ID du projet initial à assigner au manager (dropdown "Projet / organisation").
     */
    private Long projetId;

    /**
     * Nom du responsable / superviseur (dropdown "Responsable").
     */
    private String responsable;

    /**
     * Description ou notes complémentaires.
     */
    private String description;

    /**
     * Date d'échéance (optionnel).
     */
    private String dateEcheance;

    /**
     * Priorité (Basse, Normale, Haute, Urgente).
     */
    private String priorite;
}
