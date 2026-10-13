package com.spring.backend.repository;

import com.spring.backend.entity.Utilisateur;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UtilisateurRepository extends JpaRepository<Utilisateur, Integer> {
    Optional<Utilisateur> findByEmail(String email);
    boolean existsByEmail(String email);
    boolean existsByEmailAndIdNot(String email, Integer id);

    List<Utilisateur> findByEntrepriseIdAndRoleOrderByCreatedAtDesc(Integer entrepriseId, String role);
    Optional<Utilisateur> findByIdAndEntrepriseIdAndRole(Integer id, Integer entrepriseId, String role);
    Optional<Utilisateur> findByIdAndEntrepriseId(Integer id, Integer entrepriseId);
}
