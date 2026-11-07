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
    private Boolean workflowActif;
    private Long workflowId;
    private String workflowNom;
    @Builder.Default
    private List<java.util.Map<String, Object>> workflowHistorique = new ArrayList<>();
    private Integer totalTasks;
    private Integer completedTasks;
    private Integer documentCount;
    @Builder.Default
    private List<StepDto> etapes = new ArrayList<>();
    @Builder.Default
    private List<TaskResponseDto> taches = new ArrayList<>();
}
