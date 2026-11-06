package com.spring.backend.dto.project;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StepDto {
    private Long id;
    private Integer ordre;
    private String nom;
    private String roleAutorise;
    private String validateur;
    private String conditionsPassage;
    private String actionsPossibles;
    private String statut;
    private String decisionAction;
    private String decisionCommentaire;
    private String decisionParNom;
    private String decisionAt;
    @Builder.Default
    private List<EchangeEvenementDto> evenements = new ArrayList<>();
}
