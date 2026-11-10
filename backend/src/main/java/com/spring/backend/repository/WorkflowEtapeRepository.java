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

    List<WorkflowEtape> findByWorkflowInstanceIdOrderByOrdreAsc(Long workflowInstanceId);

    @Query("SELECT e FROM WorkflowEtape e WHERE e.statut = 'EN_ATTENTE_VALIDATION' AND (e.workflowInstance IS NULL OR e.workflowInstance.statut = 'ACTIF') AND e.volet.type = 'PARTENAIRE' AND e.volet.statut = 'ACTIF' AND e.volet.partenaire.id = :partnerId AND e.roleAutorise LIKE '%PARTENAIRE%'")
    List<WorkflowEtape> findPendingPartnerSteps(@Param("partnerId") Long partnerId);

    @Query("SELECT e FROM WorkflowEtape e WHERE e.volet.projet.entreprise.id = :entrepriseId AND e.decisionAt IS NOT NULL AND e.decisionAction IN ('APPROUVER','REFUSER','DEMANDER_MODIFICATION') AND e.decisionPar.role IN ('CLIENT','PARTENAIRE')")
    List<WorkflowEtape> findExternalDecisions(@Param("entrepriseId") Long entrepriseId);

    @Query("""
            SELECT e FROM WorkflowEtape e
            WHERE e.statut = 'EN_ATTENTE_VALIDATION'
              AND (e.workflowInstance IS NULL OR e.workflowInstance.statut = 'ACTIF')
              AND e.volet.type = 'CLIENT'
              AND e.volet.projet.client.id = :clientId
            ORDER BY e.updatedAt DESC
            """)
    List<WorkflowEtape> findPendingClientSteps(@Param("clientId") Long clientId);
}
