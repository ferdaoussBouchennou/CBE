package com.spring.backend.repository;

import com.spring.backend.entity.Tache;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TacheRepository extends JpaRepository<Tache, Long> {

    List<Tache> findByVoletIdOrderByCreatedAtDesc(Long voletId);

    List<Tache> findByProjetIdOrderByCreatedAtDesc(Long projetId);

    List<Tache> findByResponsableIdOrderByCreatedAtDesc(Long responsableId);

    List<Tache> findByAuteurIdOrderByCreatedAtDesc(Long auteurId);

    long countByVoletId(Long voletId);

    long countByVoletIdAndStatut(Long voletId, String statut);

    long countByProjetId(Long projetId);

    long countByProjetIdAndStatut(Long projetId, String statut);
}
