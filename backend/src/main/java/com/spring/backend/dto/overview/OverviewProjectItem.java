package com.spring.backend.dto.overview;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class OverviewProjectItem {
    private Long id;
    private String nom;
    private String code;
    private String statut;
    private String clientNom;
}
