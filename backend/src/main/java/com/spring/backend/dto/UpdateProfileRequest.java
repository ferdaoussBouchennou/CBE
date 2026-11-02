package com.spring.backend.dto;

import lombok.Data;

@Data
public class UpdateProfileRequest {
    private String prenom;
    private String nom;
    private String telephone;
}
