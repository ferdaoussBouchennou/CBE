package com.spring.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class ChangePasswordRequest {
    @NotBlank
    private String motDePasseActuel;

    @NotBlank
    private String nouveauMotDePasse;
}
