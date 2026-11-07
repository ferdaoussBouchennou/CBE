package com.spring.backend.dto.message;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class UpdateMessageRequest {
    @NotBlank
    private String contenu;
}
