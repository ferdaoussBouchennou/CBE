package com.spring.backend.repository;

import com.spring.backend.entity.Reunion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Collection;
import org.springframework.data.domain.Pageable;

@Repository
public interface ReunionRepository extends JpaRepository<Reunion, Long> {

    List<Reunion> findByProjetIdOrderByDateDebutAsc(Long projetId);

    List<Reunion> findByProjetIdAndVoletIdOrderByDateDebutAsc(Long projetId, Long voletId);

    List<Reunion> findByProjetIdAndStatutOrderByDateDebutAsc(Long projetId, String statut);

    List<Reunion> findByStatut(String statut);

    @Query("SELECT r FROM Reunion r WHERE (r.projet IS NOT NULL AND r.projet.entreprise.id = :entrepriseId) OR (r.entreprise IS NOT NULL AND r.entreprise.id = :entrepriseId) ORDER BY r.dateDebut ASC")
    List<Reunion> findByEntrepriseId(@Param("entrepriseId") Long entrepriseId);

    @Query("SELECT DISTINCT r FROM Reunion r LEFT JOIN r.participants p WHERE (r.projet IS NOT NULL AND r.projet.client.id = :clientId) OR (r.demande IS NOT NULL AND r.demande.client.id = :clientId) OR p.utilisateur.id = :clientId ORDER BY r.dateDebut ASC")
    List<Reunion> findByClientIdOrParticipant(@Param("clientId") Long clientId);

    @Query("SELECT DISTINCT r FROM Reunion r LEFT JOIN r.participants p WHERE (r.volet IS NOT NULL AND r.volet.partenaire.id = :partenaireId) OR p.utilisateur.id = :partenaireId ORDER BY r.dateDebut ASC")
    List<Reunion> findByPartenaireIdOrParticipant(@Param("partenaireId") Long partenaireId);

    List<Reunion> findByDemandeIdOrderByDateDebutDesc(Long demandeId);

    @Query("SELECT r FROM Reunion r WHERE r.projet.id IN :projectIds AND (:scopeVolets = false OR r.volet.id IN :voletIds) AND (LOWER(r.titre) LIKE :pattern OR LOWER(COALESCE(r.description, '')) LIKE :pattern) ORDER BY r.dateDebut DESC")
    List<Reunion> searchAccessible(@Param("projectIds") Collection<Long> projectIds, @Param("voletIds") Collection<Long> voletIds,
            @Param("scopeVolets") boolean scopeVolets, @Param("pattern") String pattern, Pageable pageable);
}
