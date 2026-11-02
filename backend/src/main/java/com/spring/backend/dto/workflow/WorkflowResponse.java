package com.spring.backend.dto.workflow;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class WorkflowResponse {
    private Long id;
    private String nom;
    private String description;
    private List<WorkflowStepDto> etapes;
    private long projetsCount;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
