package com.spring.backend.repository;
import com.spring.backend.entity.Livrable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface LivrableRepository extends JpaRepository<Livrable, Long> {
    List<Livrable> findByProjetIdOrderByCreatedAtDesc(Long projetId);
    List<Livrable> findByProjetIdAndStatutNot(Long projetId, String statut);
}
