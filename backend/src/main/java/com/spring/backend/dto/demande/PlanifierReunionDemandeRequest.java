package com.spring.backend.dto.demande;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlanifierReunionDemandeRequest {

    @NotBlank(message = "Le titre de la réunion est obligatoire.")
    private String titre;

    @NotNull(message = "La date et l'heure de début sont obligatoires.")
    private LocalDateTime dateDebut;

    private LocalDateTime dateFin;

    private String timeZone;

    private Integer timeZoneOffsetMinutes;

    private String lienVisio;

    private String type; // CONFERENCE ou PRESENTIELLE

    private String description;
}
