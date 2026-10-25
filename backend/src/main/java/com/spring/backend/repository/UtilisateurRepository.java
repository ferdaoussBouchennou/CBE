package com.spring.backend.repository;

import com.spring.backend.entity.Utilisateur;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UtilisateurRepository extends JpaRepository<Utilisateur, Long> {
    Optional<Utilisateur> findByEmail(String email);
    boolean existsByEmail(String email);
    boolean existsByEmailAndIdNot(String email, Long id);

    List<Utilisateur> findByEntrepriseIdAndRoleOrderByCreatedAtDesc(Long entrepriseId, String role);
    Optional<Utilisateur> findByIdAndEntrepriseIdAndRole(Long id, Long entrepriseId, String role);
    Optional<Utilisateur> findByIdAndEntrepriseId(Long id, Long entrepriseId);
}

