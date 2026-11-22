package com.spring.backend.repository;
import com.spring.backend.entity.DossierCloture;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface DossierClotureRepository extends JpaRepository<DossierCloture, Long> {
    Optional<DossierCloture> findByProjetId(Long projetId);
}
