package com.spring.backend.dto.project;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TaskResponseDto {
    private Long id;
    private Long projetId;
    private Long voletId;
    private String titre;
    private String description;
    private String statut;
    private String priorite;
    private LocalDate dateEcheance;
    private String formattedEcheance;
    private Long auteurId;
    private String auteurNom;
    private Long responsableId;
    private String responsableNom;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
