package com.spring.backend.repository;

import com.spring.backend.entity.MessageLectureVolet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MessageLectureVoletRepository extends JpaRepository<MessageLectureVolet, Long> {

    Optional<MessageLectureVolet> findByUtilisateurIdAndVoletId(Long utilisateurId, Long voletId);

    List<MessageLectureVolet> findByUtilisateurId(Long utilisateurId);
}
