package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "reunion_participant")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReunionParticipant {

    @EmbeddedId
    private ReunionParticipantId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("reunionId")
    @JoinColumn(name = "reunion_id")
    private Reunion reunion;

    @ManyToOne(fetch = FetchType.EAGER)
    @MapsId("utilisateurId")
    @JoinColumn(name = "utilisateur_id")
    private Utilisateur utilisateur;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String reponse = "EN_ATTENTE"; // EN_ATTENTE, ACCEPTE, REFUSE

    @Column(name = "motif_refus", columnDefinition = "TEXT")
    private String motifRefus;

    @Column(name = "rappel_notification_envoye", nullable = false)
    @Builder.Default
    private Boolean rappelNotificationEnvoye = false;

    @Column(name = "rappel_email_envoye", nullable = false)
    @Builder.Default
    private Boolean rappelEmailEnvoye = false;
}
