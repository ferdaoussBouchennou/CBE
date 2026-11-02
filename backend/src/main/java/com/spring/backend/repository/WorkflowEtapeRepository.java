package com.spring.backend.repository;

import com.spring.backend.entity.WorkflowEtape;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowEtapeRepository extends JpaRepository<WorkflowEtape, Long> {

    List<WorkflowEtape> findByVoletIdOrderByOrdreAsc(Long voletId);

    Optional<WorkflowEtape> findByVoletIdAndOrdre(Long voletId, Integer ordre);

    @Query("""
            SELECT e FROM WorkflowEtape e
            WHERE e.statut = 'EN_COURS'
              AND UPPER(e.roleAutorise) = 'CLIENT'
              AND e.volet.type = 'CLIENT'
              AND e.volet.projet.client.id = :clientId
            ORDER BY e.updatedAt DESC
            """)
    List<WorkflowEtape> findPendingClientSteps(@Param("clientId") Long clientId);
}
