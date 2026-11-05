package com.spring.backend.dto.project;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StepDecisionRequest {
    @NotBlank(message = "L'action est requise (MESSAGE, SOUMETTRE_VALIDATION, APPROUVER, ROUVRIR)")
    private String action;

    private String commentaire;
}
