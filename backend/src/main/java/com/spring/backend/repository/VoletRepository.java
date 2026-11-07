package com.spring.backend.repository;

import com.spring.backend.entity.Volet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface VoletRepository extends JpaRepository<Volet, Long> {

    List<Volet> findByProjetId(Long projetId);

    List<Volet> findAllByProjetIdAndType(Long projetId, String type);

    Optional<Volet> findByProjetIdAndType(Long projetId, String type);

    Optional<Volet> findFirstByProjetIdAndPartenaireIdOrderByCreatedAtDesc(Long projetId, Long partenaireId);

    Optional<Volet> findFirstByProjetIdAndPartenaireIdAndStatutOrderByCreatedAtDesc(Long projetId, Long partenaireId, String statut);

    List<Volet> findByPartenaireId(Long partenaireId);
}
