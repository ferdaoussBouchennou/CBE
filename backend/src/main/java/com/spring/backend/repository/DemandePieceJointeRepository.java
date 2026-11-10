package com.spring.backend.repository;

import com.spring.backend.entity.DemandePieceJointe;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DemandePieceJointeRepository extends JpaRepository<DemandePieceJointe, Long> {
    List<DemandePieceJointe> findByDemandeIdOrderByCreatedAtDesc(Long demandeId);
    Optional<DemandePieceJointe> findByIdAndDemandeId(Long id, Long demandeId);
}
