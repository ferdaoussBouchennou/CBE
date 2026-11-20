package com.spring.backend.dto.reunion;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ReunionResponse {

    private Long id;
    private Long projetId;
    private String projetNom;
    private Long demandeId;
    private Long voletId;
    private String voletType;
    private String voletNom;
    private String avecNom;
    private String clientNom;
    private String partenaireNom;
    private String titre;
    private String description;
    private LocalDateTime dateDebut;
    private LocalDateTime dateFin;
    private String timeZone;
    private String lienVisio;
    private String lieuNom;
    private String lieuAdresse;
    private String lieuVille;
    private String lieuComplement;
    private Double lieuLatitude;
    private Double lieuLongitude;
    private LocalDateTime lieuModifieAt;
    private String statut;
    private String type;
    private Boolean rappelEnvoye;
    private Integer rappelMinutes;
    private String compteRendu;
    private String motifAnnulation;
    private Long auteurId;
    private String auteurNom;
    private String auteurEmail;
    private List<ParticipantDto> participants;
    private LocalDateTime createdAt;
}
