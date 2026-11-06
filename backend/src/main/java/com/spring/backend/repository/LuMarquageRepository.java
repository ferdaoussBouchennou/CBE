package com.spring.backend.repository;

import com.spring.backend.entity.LuMarquage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface LuMarquageRepository extends JpaRepository<LuMarquage, Long> {

    List<LuMarquage> findByUtilisateurId(Long utilisateurId);

    Optional<LuMarquage> findByUtilisateurIdAndTypeAndRef(Long utilisateurId, String type, String ref);
}
