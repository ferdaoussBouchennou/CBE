package com.spring.backend.dto.partner;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PartnerStatusRequest {

    @NotNull(message = "Le statut actif (true/false) est obligatoire")
    private Boolean actif;
}
