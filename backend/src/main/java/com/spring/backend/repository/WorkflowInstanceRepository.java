package com.spring.backend.repository;

import com.spring.backend.entity.WorkflowInstance;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface WorkflowInstanceRepository extends JpaRepository<WorkflowInstance, Long> {
    Optional<WorkflowInstance> findByVoletIdAndStatut(Long voletId, String statut);
    List<WorkflowInstance> findByVoletIdOrderByCreatedAtDesc(Long voletId);
    long countByModeleId(Long modeleId);
}
