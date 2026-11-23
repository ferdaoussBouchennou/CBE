package com.spring.backend.dto.audit;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class AuditResponse {

    private Long id;
    private String action;
    private String entiteType;
    private Long entiteId;
    private Long utilisateurId;
    private Long projetId;
    private String details;
    private String utilisateurNom;
    private String utilisateurEmail;
    private String utilisateurRoleLabel;
    private String resume;
    private String categorie;
    private String description;
    private String detail;
    private String projetNom;
    private LocalDateTime createdAt;
    private String ip;
}
