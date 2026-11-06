package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Espace client : dernière lecture du fil de messages d'un projet par un utilisateur.
 * Permet de calculer le nombre de messages non lus (messages d'un autre auteur
 * postérieurs à {@code derniereLectureAt}).
 */
@Entity
@Table(name = "message_lecture",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_message_lecture",
                columnNames = {"utilisateur_id", "projet_id"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MessageLecture {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "utilisateur_id", nullable = false)
    private Utilisateur utilisateur;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "projet_id", nullable = false)
    private Projet projet;

    @Column(name = "derniere_lecture_at", nullable = false)
    private LocalDateTime derniereLectureAt;
}
