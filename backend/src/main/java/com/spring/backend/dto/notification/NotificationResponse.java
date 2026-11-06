package com.spring.backend.dto.notification;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationResponse {
    private String id;
    private String type;
    private String titre;
    private String message;
    private LocalDateTime date;
    private Long projetId;
    private Long reunionId;
    private Long demandeId;
    private Boolean lu;
}
