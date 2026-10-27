package com.spring.backend.dto.project;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TaskCreateRequest {

    @NotBlank(message = "Le titre de la tâche est obligatoire")
    private String titre;

    private String description;
    private String statut; // A_FAIRE, EN_COURS, TERMINEE
    private String priorite; // BASSE, NORMALE, HAUTE
    private LocalDate dateEcheance;
    private Long responsableId;
}
