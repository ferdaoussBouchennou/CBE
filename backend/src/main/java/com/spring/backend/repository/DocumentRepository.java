package com.spring.backend.repository;

import com.spring.backend.entity.Document;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DocumentRepository extends JpaRepository<Document, Long> {

    List<Document> findByProjetIdAndSupprimeOrderByCreatedAtDesc(Long projetId, Boolean supprime);

    List<Document> findByProjetIdAndVoletIdAndSupprime(Long projetId, Long voletId, Boolean supprime);
}
