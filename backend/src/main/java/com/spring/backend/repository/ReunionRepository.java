package com.spring.backend.repository;

import com.spring.backend.entity.Reunion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ReunionRepository extends JpaRepository<Reunion, Long> {

    List<Reunion> findByProjetIdOrderByDateDebutAsc(Long projetId);

    List<Reunion> findByProjetIdAndStatutOrderByDateDebutAsc(Long projetId, String statut);

    @Query("SELECT r FROM Reunion r WHERE (r.projet IS NOT NULL AND r.projet.entreprise.id = :entrepriseId) OR (r.entreprise IS NOT NULL AND r.entreprise.id = :entrepriseId) ORDER BY r.dateDebut ASC")
    List<Reunion> findByEntrepriseId(@Param("entrepriseId") Long entrepriseId);

    @Query("SELECT DISTINCT r FROM Reunion r LEFT JOIN r.participants p WHERE (r.projet IS NOT NULL AND r.projet.client.id = :clientId) OR (r.demande IS NOT NULL AND r.demande.client.id = :clientId) OR p.utilisateur.id = :clientId ORDER BY r.dateDebut ASC")
    List<Reunion> findByClientIdOrParticipant(@Param("clientId") Long clientId);

    List<Reunion> findByDemandeIdOrderByDateDebutDesc(Long demandeId);
}
