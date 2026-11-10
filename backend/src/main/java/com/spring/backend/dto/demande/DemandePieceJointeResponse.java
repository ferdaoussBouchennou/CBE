package com.spring.backend.dto.demande;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class DemandePieceJointeResponse {
    private Long id;
    private String nom;
    private Long taille;
}
