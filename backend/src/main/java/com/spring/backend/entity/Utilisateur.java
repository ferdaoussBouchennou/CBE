package com.spring.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "utilisateur")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Utilisateur {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "entreprise_id", nullable = false)
    private Entreprise entreprise;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "mot_de_passe_hash", length = 255)
    private String motDePasseHash;

    @Column(nullable = false, length = 100)
    private String nom;

    @Column(nullable = false, length = 100)
    private String prenom;

    @Column(length = 30)
    private String telephone;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String role = "ENTREPRISE";

    @Column(length = 50)
    @Builder.Default
    private String profil = "ADMIN";

    @Column(nullable = false)
    @Builder.Default
    private Boolean actif = true;

    @Column(name = "must_change_password", nullable = false)
    @Builder.Default
    private Boolean mustChangePassword = false;

    @Column(name = "mdp_temp_expire_at")
    private LocalDateTime mdpTempExpireAt;

    @Column(name = "reset_token_hash", length = 255)
    private String resetTokenHash;

    @Column(name = "reset_token_expires_at")
    private LocalDateTime resetTokenExpiresAt;

    @Column(name = "reset_token_type", length = 20)
    private String resetTokenType;

    @Column(name = "session_version", nullable = false)
    @Builder.Default
    private Long sessionVersion = 0L;

    @Column(name = "derniere_connexion")
    private LocalDateTime derniereConnexion;

    @Column(name = "password_changed_at")
    private LocalDateTime passwordChangedAt;

    @Column(name = "notification_etape", nullable = false)
    @Builder.Default
    private Boolean notificationEtape = true;
    @Column(name = "notification_message", nullable = false)
    @Builder.Default
    private Boolean notificationMessage = true;
    @Column(name = "notification_reunion", nullable = false)
    @Builder.Default
    private Boolean notificationReunion = true;
    @Column(name = "notification_tache", nullable = false)
    @Builder.Default
    private Boolean notificationTache = true;
    @Column(name = "notification_demande", nullable = false)
    @Builder.Default
    private Boolean notificationDemande = true;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "raison_sociale", length = 255)
    private String raisonSociale;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
