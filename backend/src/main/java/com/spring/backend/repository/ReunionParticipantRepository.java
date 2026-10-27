package com.spring.backend.repository;

import com.spring.backend.entity.ReunionParticipant;
import com.spring.backend.entity.ReunionParticipantId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ReunionParticipantRepository extends JpaRepository<ReunionParticipant, ReunionParticipantId> {

    List<ReunionParticipant> findByReunionId(Long reunionId);

    Optional<ReunionParticipant> findByReunionIdAndUtilisateurId(Long reunionId, Long utilisateurId);
}
