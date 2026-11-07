package com.spring.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class SetPasswordRequest {
    @NotBlank private String token;
    @NotBlank private String nouveauMotDePasse;
    @NotBlank private String confirmationMotDePasse;
}
