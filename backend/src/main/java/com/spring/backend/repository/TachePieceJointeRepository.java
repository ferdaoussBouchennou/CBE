package com.spring.backend.repository;
import com.spring.backend.entity.TachePieceJointe;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface TachePieceJointeRepository extends JpaRepository<TachePieceJointe, Long> {
    List<TachePieceJointe> findByTacheIdOrderByCreatedAtAsc(Long tacheId);
    Optional<TachePieceJointe> findByIdAndTacheId(Long id, Long tacheId);
}
