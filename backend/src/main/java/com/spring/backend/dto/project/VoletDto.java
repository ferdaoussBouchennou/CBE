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
public class VoletDto {
    private Long id;
    private String type;
    private Long partenaireId;
    private String partenaireNom;
    private String statut;
    @Builder.Default
    private List<StepDto> etapes = new ArrayList<>();
}
