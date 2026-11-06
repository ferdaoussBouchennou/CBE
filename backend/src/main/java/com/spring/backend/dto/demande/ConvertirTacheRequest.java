package com.spring.backend.dto.demande;

import lombok.Data;

import java.time.LocalDate;

/**
 * Paramètres (tous optionnels) pour convertir une demande d'évolution acceptée
 * en tâche dans le volet client du projet concerné. Les valeurs absentes sont
 * déduites de la demande.
 */
@Data
public class ConvertirTacheRequest {

    private String titre;
    private String description;
    private LocalDate dateEcheance;
    private String priorite; // BASSE, NORMALE, HAUTE
}
