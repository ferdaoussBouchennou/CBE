package com.spring.backend.repository;

import com.spring.backend.entity.JournalAudit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface JournalAuditRepository extends JpaRepository<JournalAudit, Long> {

    List<JournalAudit> findByProjetIdOrderByCreatedAtDesc(Long projetId);

    List<JournalAudit> findByEntrepriseIdOrderByCreatedAtDesc(Long entrepriseId);
}
