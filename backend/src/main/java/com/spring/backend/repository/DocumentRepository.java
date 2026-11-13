package com.spring.backend.repository;

import com.spring.backend.entity.Document;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DocumentRepository extends JpaRepository<Document, Long> {

    List<Document> findByProjetIdAndSupprimeAndReunionIsNullOrderByCreatedAtDesc(Long projetId, Boolean supprime);

    List<Document> findByReunionIdAndSupprimeOrderByCreatedAtDesc(Long reunionId, Boolean supprime);

    List<Document> findByProjetIdAndVoletIdAndSupprimeAndReunionIsNull(Long projetId, Long voletId, Boolean supprime);
    java.util.Optional<Document> findFirstByTacheIdAndCheminStockage(Long tacheId, String cheminStockage);

    @Query("""
            SELECT d FROM Document d
            WHERE d.supprime = false
              AND d.projet.client.id = :clientId
              AND d.volet.type = 'CLIENT'
              AND d.volet.statut = 'ACTIF'
              AND d.reunion IS NULL
            ORDER BY d.createdAt DESC
            """)
    List<Document> findVisibleForClient(@Param("clientId") Long clientId);
}
