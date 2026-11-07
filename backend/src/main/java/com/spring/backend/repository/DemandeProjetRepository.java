package com.spring.backend.repository;

import com.spring.backend.entity.DemandeProjet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DemandeProjetRepository extends JpaRepository<DemandeProjet, Long> {

    List<DemandeProjet> findByEntrepriseIdOrderByCreatedAtDesc(Long entrepriseId);

    List<DemandeProjet> findByClientIdOrderByCreatedAtDesc(Long clientId);

    List<DemandeProjet> findByProjetIdAndEntrepriseIdOrderByCreatedAtDesc(Long projetId, Long entrepriseId);

    Optional<DemandeProjet> findByIdAndEntrepriseId(Long id, Long entrepriseId);
}
