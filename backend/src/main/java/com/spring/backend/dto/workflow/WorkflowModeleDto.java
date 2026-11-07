package com.spring.backend.dto.workflow;

import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class WorkflowModeleDto {

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class EtapeModele {
        private Integer ordre;
        private String nom;
        private String description;
        private String roleAutorise;      // ENTREPRISE | CLIENT | PARTENAIRE
        private String actionsPossibles;  // ex: "APPROUVER,REJETER"
        private String conditionsPassage;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class Request {
        private String nom;
        private String description;
        private List<EtapeModele> etapes;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class Response {
        private Long id;
        private String nom;
        private String description;
        private List<EtapeModele> etapes;
        private Long entrepriseId;
        private Long voletsCount;
        private Long projetsCount;
        private Boolean archive;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ApplyRequest {
        private Long voletId;
        private Boolean confirmReplacement;
    }
}
