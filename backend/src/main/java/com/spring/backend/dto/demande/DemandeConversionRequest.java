package com.spring.backend.dto.demande;

import lombok.Data;
import com.spring.backend.dto.project.StepDto;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Paramètres (tous optionnels) pour convertir une demande « nouveau projet »
 * acceptée en projet réel. Les valeurs absentes sont déduites de la demande.
 */
@Data
public class DemandeConversionRequest {

    private String titre;
    private Long managerId;
    private LocalDate dateDebut;
    private LocalDate dateEcheance;
    private String description;
    private List<Long> partenaireIds;
    private String nom;
    private String code;
    private String statut;
    private LocalDate dateFin;
    private Long clientId;
    private List<Long> managerIds;
    private List<Long> partnerIds;
    private List<StepDto> clientWorkflow;
    private Map<Long, List<StepDto>> partnerWorkflows;
    private Long clientWorkflowModeleId;
    private Map<Long, Long> partnerWorkflowModeleIds;
}
