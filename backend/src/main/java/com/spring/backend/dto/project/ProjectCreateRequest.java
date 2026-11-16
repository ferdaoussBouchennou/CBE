package com.spring.backend.dto.project;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProjectCreateRequest {

    @NotBlank(message = "Le nom du projet est obligatoire")
    private String nom;

    private String code;
    private String description;
    private String statut;
    private LocalDate dateDebut;
    private LocalDate dateFin;
    private LocalDate dateEcheance;

    @NotNull(message = "Le client est obligatoire")
    private Long clientId;

    private List<Long> managerIds;

    /** Legacy field accepted for older clients during migration. */
    private Long managerId;

    private List<Long> partnerIds;

    private List<StepDto> clientWorkflow;

    private Map<Long, List<StepDto>> partnerWorkflows;
    private Long clientWorkflowModeleId;
    private Map<Long, Long> partnerWorkflowModeleIds;
    private Long demandeId;
}
