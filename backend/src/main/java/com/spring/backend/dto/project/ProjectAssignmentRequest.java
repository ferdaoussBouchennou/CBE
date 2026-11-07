package com.spring.backend.dto.project;

import lombok.Data;

import java.util.List;

@Data
public class ProjectAssignmentRequest {
    private List<Long> managerIds;
    private List<Long> partnerIds;
}
