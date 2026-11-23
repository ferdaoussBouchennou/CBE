package com.spring.backend.repository;

import com.spring.backend.entity.DemandeProjet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.Collection;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

@Repository
public interface DemandeProjetRepository extends JpaRepository<DemandeProjet, Long> {

    List<DemandeProjet> findByEntrepriseIdOrderByCreatedAtDesc(Long entrepriseId);

    List<DemandeProjet> findByClientIdOrderByCreatedAtDesc(Long clientId);

    List<DemandeProjet> findByProjetIdAndEntrepriseIdOrderByCreatedAtDesc(Long projetId, Long entrepriseId);

    Optional<DemandeProjet> findByIdAndEntrepriseId(Long id, Long entrepriseId);

    @Query("SELECT d FROM DemandeProjet d WHERE d.entreprise.id = :entrepriseId AND (LOWER(d.titre) LIKE :pattern OR LOWER(COALESCE(d.description, '')) LIKE :pattern) ORDER BY d.createdAt DESC")
    List<DemandeProjet> searchByEnterprise(@Param("entrepriseId") Long entrepriseId, @Param("pattern") String pattern, Pageable pageable);

    @Query("SELECT d FROM DemandeProjet d WHERE d.entreprise.id = :entrepriseId AND d.client.id = :clientId AND (LOWER(d.titre) LIKE :pattern OR LOWER(COALESCE(d.description, '')) LIKE :pattern) ORDER BY d.createdAt DESC")
    List<DemandeProjet> searchByClient(@Param("entrepriseId") Long entrepriseId, @Param("clientId") Long clientId, @Param("pattern") String pattern, Pageable pageable);

    @Query("SELECT d FROM DemandeProjet d WHERE d.entreprise.id = :entrepriseId AND (d.projet.id IN :projectIds OR d.projetCree.id IN :projectIds) AND (LOWER(d.titre) LIKE :pattern OR LOWER(COALESCE(d.description, '')) LIKE :pattern) ORDER BY d.createdAt DESC")
    List<DemandeProjet> searchByManagerProjects(@Param("entrepriseId") Long entrepriseId, @Param("projectIds") Collection<Long> projectIds, @Param("pattern") String pattern, Pageable pageable);
}
