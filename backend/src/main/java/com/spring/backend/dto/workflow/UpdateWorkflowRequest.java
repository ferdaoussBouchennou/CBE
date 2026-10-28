package com.spring.backend.dto.workflow;

import lombok.Data;

import java.util.List;

@Data
public class UpdateWorkflowRequest {
    private String nom;
    private String description;
    private List<WorkflowStepDto> etapes;
}
