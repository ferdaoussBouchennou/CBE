package com.spring.backend.dto.project;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProjectAssociationDto {
    private Long projetId;
    private String code;
    private String nom;
    private Long voletId;
    private String voletStatut;
}
