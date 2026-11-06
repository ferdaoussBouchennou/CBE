package com.spring.backend.dto.message;

import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Builder
public class MessageResponse {
    private Long id;
    private Long projetId;
    private Long voletId;
    private Long tacheId;
    private Long auteurId;
    private String auteurNom;
    private String auteurRole;
    private String contenu;
    private LocalDateTime createdAt;
    private LocalDateTime editedAt;
    private Boolean supprime;
}
