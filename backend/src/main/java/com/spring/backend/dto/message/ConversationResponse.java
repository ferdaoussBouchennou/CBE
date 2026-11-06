package com.spring.backend.dto.message;

import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * Conversation (fil de discussion) côté entreprise : un fil par volet et par
 * projet. Utilisée pour la liste des conversations dans l'espace entreprise.
 */
@Data
@Builder
public class ConversationResponse {

    private Long projetId;
    private String projetCode;
    private String projetNom;
    private String projetStatut;

    private Long voletId;
    private String voletType; // CLIENT ou PARTENAIRE
    private String voletStatut;

    /** Interlocuteur du volet : le client (volet client) ou le partenaire. */
    private Long interlocuteurId;
    private String interlocuteurNom;
    private String interlocuteurRole;

    private String dernierMessage;
    private LocalDateTime dernierMessageAt;
    private String dernierMessageAuteurNom;

    private long nonLus;
}
