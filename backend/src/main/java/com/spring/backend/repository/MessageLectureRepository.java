package com.spring.backend.repository;

import com.spring.backend.entity.MessageLecture;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface MessageLectureRepository extends JpaRepository<MessageLecture, Long> {

    Optional<MessageLecture> findByUtilisateurIdAndProjetId(Long utilisateurId, Long projetId);
}
