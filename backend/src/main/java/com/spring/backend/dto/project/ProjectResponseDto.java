package com.spring.backend.dto.project;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProjectResponseDto {

    private Long id;
    private String code;
    private String nom;
    private String description;
    private String statut;
    private LocalDate dateDebut;
    private LocalDate dateFin;
    private String dateEcheance;
    private Integer avancement;

    private Long clientId;
    private String clientNom;
    private String clientEntreprise;
    private String clientEmail;

    private Long managerId;
    private String managerNom;
    private String managerEmail;
    private List<String> managers;
    private List<Long> managerIds;

    private Integer tachesCount;
    private Integer messagesCount;
    private Integer sujetsTotal;
    private Integer sujetsApprouves;
    private Integer sujetsEnAttente;

    @Builder.Default
    private List<VoletDto> volets = new ArrayList<>();

    @Builder.Default
    private List<PartnerSummaryDto> partenaires = new ArrayList<>();

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
