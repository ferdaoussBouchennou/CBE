package com.spring.backend.dto.manager;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ManagerStatusRequest {

    @NotNull(message = "Le statut actif (true/false) est obligatoire")
    private Boolean actif;
}
