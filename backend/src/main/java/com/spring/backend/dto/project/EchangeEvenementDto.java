package com.spring.backend.dto.project;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EchangeEvenementDto {
    private Long id;
    private Long sujetId;
    private String type;
    private String contenu;
    private String statutApres;
    private Long documentId;
    private Long auteurId;
    private String auteurNom;
    private String auteurRole;
    private String createdAt;
}
