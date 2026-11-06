package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

/**
 * Espace client : marquage « lu » d'une notification pour un utilisateur donné.
 * Les notifications sont calculées à la volée (ids synthétiques « type-ref »),
 * on ne stocke donc que le marquage de lecture par utilisateur.
 */
@Entity
@Table(name = "lu_marquage",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_lu_marquage",
                columnNames = {"utilisateur_id", "type", "ref"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LuMarquage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "utilisateur_id", nullable = false)
    private Utilisateur utilisateur;

    @Column(nullable = false, length = 50)
    private String type;

    @Column(name = "ref", nullable = false, length = 100)
    private String ref;

    @CreationTimestamp
    @Column(name = "lu_at", nullable = false, updatable = false)
    private LocalDateTime luAt;
}
