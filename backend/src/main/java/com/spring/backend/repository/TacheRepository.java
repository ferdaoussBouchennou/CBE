package com.spring.backend.repository;

import com.spring.backend.entity.Tache;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Collection;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

@Repository
public interface TacheRepository extends JpaRepository<Tache, Long> {

    List<Tache> findByVoletIdOrderByCreatedAtDesc(Long voletId);

    List<Tache> findByProjetIdOrderByCreatedAtDesc(Long projetId);

    List<Tache> findByResponsableIdOrderByCreatedAtDesc(Long responsableId);

    List<Tache> findByAuteurIdOrderByCreatedAtDesc(Long auteurId);

    @Query("SELECT t FROM Tache t WHERE t.projet.id IN :projectIds AND (:scopeVolets = false OR t.volet.id IN :voletIds) AND (LOWER(t.titre) LIKE :pattern OR LOWER(COALESCE(t.description, '')) LIKE :pattern) ORDER BY t.createdAt DESC")
    List<Tache> searchAccessible(@Param("projectIds") Collection<Long> projectIds, @Param("voletIds") Collection<Long> voletIds,
            @Param("scopeVolets") boolean scopeVolets, @Param("pattern") String pattern, Pageable pageable);

    long countByVoletId(Long voletId);

    long countByVoletIdAndStatut(Long voletId, String statut);

    long countByProjetId(Long projetId);

    long countByProjetIdAndStatut(Long projetId, String statut);
}
