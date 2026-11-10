package com.spring.backend.dto.demande;

import lombok.Data;

import java.time.LocalDate;
import java.util.List;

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
}
