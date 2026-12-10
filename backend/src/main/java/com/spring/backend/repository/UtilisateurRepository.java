package com.spring.backend.repository;

import com.spring.backend.entity.Utilisateur;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UtilisateurRepository extends JpaRepository<Utilisateur, Long> {
    Optional<Utilisateur> findByEmail(String email);
    Optional<Utilisateur> findByResetTokenHash(String resetTokenHash);
    boolean existsByEmail(String email);
    boolean existsByEmailAndIdNot(String email, Long id);
    long countByEntrepriseId(Long entrepriseId);

    List<Utilisateur> findByEntrepriseIdAndRoleOrderByCreatedAtDesc(Long entrepriseId, String role);
    List<Utilisateur> findByEntrepriseIdAndProfil(Long entrepriseId, String profil);
    List<Utilisateur> findByEntrepriseIdAndProfilOrderByCreatedAtDesc(Long entrepriseId, String profil);
    List<Utilisateur> findByEntrepriseIdAndRole(Long entrepriseId, String role);
    Optional<Utilisateur> findByIdAndEntrepriseIdAndRole(Long id, Long entrepriseId, String role);
    Optional<Utilisateur> findByIdAndEntrepriseIdAndProfil(Long id, Long entrepriseId, String profil);
    Optional<Utilisateur> findByIdAndEntrepriseId(Long id, Long entrepriseId);
}
