package com.spring.backend.repository;

import com.spring.backend.entity.Message;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MessageRepository extends JpaRepository<Message, Long> {

    @Query("SELECT m FROM Message m WHERE m.projet.id = :projetId AND m.supprime = false ORDER BY m.createdAt ASC")
    List<Message> findByProjetId(@Param("projetId") Long projetId);

    @Query("SELECT m FROM Message m WHERE m.projet.id = :projetId AND m.volet.id = :voletId AND m.supprime = false ORDER BY m.createdAt ASC")
    List<Message> findByProjetIdAndVoletId(@Param("projetId") Long projetId, @Param("voletId") Long voletId);

    @Query("SELECT m FROM Message m WHERE m.tache.id = :tacheId AND m.supprime = false ORDER BY m.createdAt ASC")
    List<Message> findByTacheId(@Param("tacheId") Long tacheId);

    @Query("SELECT m FROM Message m WHERE m.volet.id = :voletId AND m.supprime = false ORDER BY m.createdAt ASC")
    List<Message> findByVoletId(@Param("voletId") Long voletId);

    @Query("SELECT m FROM Message m WHERE m.volet.id = :voletId ORDER BY m.createdAt ASC")
    List<Message> findConversationHistoryByVoletId(@Param("voletId") Long voletId);

    @Query("SELECT m FROM Message m WHERE m.projet.id = :projetId ORDER BY m.createdAt ASC")
    List<Message> findConversationHistoryByProjetId(@Param("projetId") Long projetId);
}
