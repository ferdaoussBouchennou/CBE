package com.spring.backend.dto.reunion;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;
import lombok.Data;

@Data
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ParticipantDto {

    private Long userId;
    private String nom;
    private String prenom;
    private String email;
    private String reponse;
    private String motifRefus;
}
