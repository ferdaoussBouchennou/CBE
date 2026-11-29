package com.spring.backend.dto;

import lombok.Data;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.Map;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class UpdateProfileRequest {
    private String prenom;
    private String nom;
    private String telephone;
    private String adresseEntreprise;
    private Map<String, Boolean> preferencesNotifications;
}
