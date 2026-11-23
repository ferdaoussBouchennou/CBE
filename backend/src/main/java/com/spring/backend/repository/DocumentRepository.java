package com.spring.backend.repository;

import com.spring.backend.entity.Document;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Collection;
import org.springframework.data.domain.Pageable;

@Repository
public interface DocumentRepository extends JpaRepository<Document, Long> {

    List<Document> findByProjetIdAndSupprimeAndReunionIsNullOrderByCreatedAtDesc(Long projetId, Boolean supprime);

    List<Document> findByReunionIdAndSupprimeOrderByCreatedAtDesc(Long reunionId, Boolean supprime);

    List<Document> findByProjetIdAndVoletIdAndSupprimeAndReunionIsNull(Long projetId, Long voletId, Boolean supprime);
    java.util.Optional<Document> findFirstByTacheIdAndCheminStockage(Long tacheId, String cheminStockage);

    @Query("SELECT d FROM Document d WHERE d.supprime = false AND d.projet.id IN :projectIds AND (:scopeVolets = false OR d.volet.id IN :voletIds) AND LOWER(d.nom) LIKE :pattern ORDER BY d.createdAt DESC")
    List<Document> searchAccessible(@Param("projectIds") Collection<Long> projectIds, @Param("voletIds") Collection<Long> voletIds,
            @Param("scopeVolets") boolean scopeVolets, @Param("pattern") String pattern, Pageable pageable);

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
