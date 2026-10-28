package com.spring.backend.dto.reunion;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
public class UpdateReunionRequest {

    private String titre;
    private String description;
    private LocalDateTime dateDebut;
    private LocalDateTime dateFin;
    private String lienVisio;
    private String type;
    private String statut;
    private String compteRendu;
    private List<Long> participantIds;
}
