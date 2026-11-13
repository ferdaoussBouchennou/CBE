package com.spring.backend.dto.document;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class DocumentResponse {

    private Long id;
    private Long projetId;
    private String projetNom;
    private Long voletId;
    private Long tacheId;
    private Long reunionId;
    private String nom;
    private String typeMime;
    private Long taille;
    private Long deposePar;
    private String deposeParNom;
    private LocalDateTime createdAt;
    private Long sujetId;
    private String origine;
    private String resourceType;
    private Long demandeId;
    private Long pieceJointeId;
    private Long clientId;
}
