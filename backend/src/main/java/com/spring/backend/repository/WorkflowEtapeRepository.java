package com.spring.backend.repository;

import com.spring.backend.entity.WorkflowEtape;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowEtapeRepository extends JpaRepository<WorkflowEtape, Long> {

    List<WorkflowEtape> findByVoletIdOrderByOrdreAsc(Long voletId);

    Optional<WorkflowEtape> findByVoletIdAndOrdre(Long voletId, Integer ordre);
}
