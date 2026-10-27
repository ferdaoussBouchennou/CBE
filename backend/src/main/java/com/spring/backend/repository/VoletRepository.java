package com.spring.backend.repository;

import com.spring.backend.entity.Volet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface VoletRepository extends JpaRepository<Volet, Long> {

    List<Volet> findByProjetId(Long projetId);

    Optional<Volet> findByProjetIdAndType(Long projetId, String type);

    Optional<Volet> findByProjetIdAndPartenaireId(Long projetId, Long partenaireId);

    List<Volet> findByPartenaireId(Long partenaireId);
}
