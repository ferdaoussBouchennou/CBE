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
    private String timeZone;
    private Integer timeZoneOffsetMinutes;
    private String lienVisio;
    private String lieuNom;
    private String lieuAdresse;
    private String lieuVille;
    private String lieuComplement;
    private Double lieuLatitude;
    private Double lieuLongitude;
    private String type; // EN_LIGNE, PRESENTIEL
    private String voletType; // CLIENT, PARTENAIRE
    private Integer rappelMinutes;
    private List<Long> participantIds;
}
