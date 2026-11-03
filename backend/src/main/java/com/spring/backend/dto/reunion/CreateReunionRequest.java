package com.spring.backend.dto.reunion;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
public class CreateReunionRequest {

    private Long projetId;
    private Long voletId;
    private String titre;
    private String description;
    private LocalDateTime dateDebut;
    private LocalDateTime dateFin;
    private String lienVisio;
    private String type; // CONFERENCE, PRESENTIELLE
    private String voletType; // CLIENT, PARTENAIRE
    private List<Long> participantIds;
}
