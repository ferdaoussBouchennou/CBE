package com.spring.backend.dto.message;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CreateMessageRequest {
    @NotBlank(message = "Le contenu du message est obligatoire")
    private String contenu;
    private Long tacheId;
    private Long voletId;
}
