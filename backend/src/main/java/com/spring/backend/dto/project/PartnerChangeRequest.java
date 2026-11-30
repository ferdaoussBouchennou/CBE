package com.spring.backend.dto.project;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import java.util.List;

@Data
public class PartnerChangeRequest {
    @NotNull private Long nouveauPartenaireId;
    @NotBlank @Size(min = 20, max = 2000, message = "Le motif doit contenir au moins 20 caractères.") private String motif;
    private List<StepDto> workflow;
    private Long workflowModeleId;
    private String repriseTaches; // REAFFECTER or ANNULER
}
