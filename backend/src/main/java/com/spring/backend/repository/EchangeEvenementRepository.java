package com.spring.backend.repository;

import com.spring.backend.entity.EchangeEvenement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface EchangeEvenementRepository extends JpaRepository<EchangeEvenement, Long> {

    List<EchangeEvenement> findBySujetIdOrderByCreatedAtAsc(Long sujetId);

    List<EchangeEvenement> findByVoletIdOrderByCreatedAtAsc(Long voletId);

    List<EchangeEvenement> findByProjetIdOrderByCreatedAtAsc(Long projetId);
}
