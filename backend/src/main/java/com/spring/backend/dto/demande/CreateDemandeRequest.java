package com.spring.backend.dto.demande;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.time.LocalDate;

@Data
public class CreateDemandeRequest {

    @NotBlank(message = "L'intitulé de la demande est obligatoire.")
    private String titre;

    private String description;

    private String besoin;

    private LocalDate echeanceSouhaitee;

    /** NOUVEAU_PROJET (défaut si absent) ou EVOLUTION. */
    private String type;

    /** Projet concerné : obligatoire (et appartenant au client) pour le type EVOLUTION. */
    private Long projetId;
}
