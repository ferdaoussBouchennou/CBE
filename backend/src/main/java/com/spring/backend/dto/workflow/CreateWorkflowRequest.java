package com.spring.backend.dto.workflow;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.time.LocalDate;
import java.util.List;

@Data
public class CreateWorkflowRequest {

    @NotBlank(message = "Le nom du workflow est obligatoire.")
    private String nom;

    private String description;

    private Long projetId;

    private Long responsableId;

    private LocalDate dateEcheance;

    private String priorite;

    private List<WorkflowStepDto> etapes;
}
