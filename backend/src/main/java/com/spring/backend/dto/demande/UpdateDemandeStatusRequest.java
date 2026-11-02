package com.spring.backend.dto.demande;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class UpdateDemandeStatusRequest {

    @NotBlank
    private String statut;

    private String commentaire;
}
