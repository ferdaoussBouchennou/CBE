package com.spring.backend.dto.project;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PartnerSummaryDto {
    private Long id;
    private String nom;
    private String raisonSociale;
    private String code;
    private String email;
}
