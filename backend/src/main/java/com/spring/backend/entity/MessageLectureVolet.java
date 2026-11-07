package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Espace entreprise : dernière lecture du fil de messages d'un volet par un
 * utilisateur. Un fil de discussion est identifié par le couple (projet, volet).
 * Permet de calculer le nombre de messages non lus d'une conversation.
 */
@Entity
@Table(name = "message_lecture_volet",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_message_lecture_volet",
                columnNames = {"utilisateur_id", "volet_id"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MessageLectureVolet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "utilisateur_id", nullable = false)
    private Utilisateur utilisateur;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "volet_id", nullable = false)
    private Volet volet;

    @Column(name = "derniere_lecture_at", nullable = false)
    private LocalDateTime derniereLectureAt;
}
