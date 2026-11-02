package com.spring.backend.dto.workflow;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowStepDto {
    private Integer ordre;
    private String nom;
    private String roleAutorise; // ENTREPRISE, CLIENT, PARTENAIRE
    private String conditionsPassage;
    private String actionsPossibles; // APPROUVER,REJETER
}
