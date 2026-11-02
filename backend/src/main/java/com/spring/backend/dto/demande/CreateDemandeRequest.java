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
}
