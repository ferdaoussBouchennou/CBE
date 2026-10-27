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

    @Query("SELECT r FROM Reunion r WHERE r.projet.entreprise.id = :entrepriseId ORDER BY r.dateDebut ASC")
    List<Reunion> findByEntrepriseId(@Param("entrepriseId") Long entrepriseId);
}
