package com.spring.backend.repository;

import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Utilisateur;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProjetRepository extends JpaRepository<Projet, Long> {

    List<Projet> findByEntrepriseIdOrderByCreatedAtDesc(Long entrepriseId);

    Optional<Projet> findByIdAndEntrepriseId(Long id, Long entrepriseId);

    List<Projet> findByClientIdOrderByCreatedAtDesc(Long clientId);

    List<Projet> findByManagerIdOrderByCreatedAtDesc(Long managerId);

    long countByManagerId(Long managerId);

    boolean existsByManagerIdAndClientId(Long managerId, Long clientId);

    @Query("SELECT DISTINCT p.client FROM Projet p WHERE p.manager.id = :managerId AND p.client IS NOT NULL")
    List<Utilisateur> findDistinctClientsByManagerId(@Param("managerId") Long managerId);

    @Query("SELECT DISTINCT v.partenaire FROM Volet v WHERE v.projet.manager.id = :managerId AND v.partenaire IS NOT NULL")
    List<Utilisateur> findDistinctPartenairesByManagerId(@Param("managerId") Long managerId);

    @Query("SELECT COUNT(v) FROM Volet v WHERE v.projet.manager.id = :managerId AND v.partenaire.id = :partenaireId")
    long countPartenaireOnManagerProjects(@Param("managerId") Long managerId, @Param("partenaireId") Long partenaireId);

    long countByClientId(Long clientId);

    @Query("SELECT COUNT(DISTINCT p) FROM Projet p JOIN p.volets v WHERE v.partenaire.id = :partenaireId")
    long countByPartenaireId(@Param("partenaireId") Long partenaireId);

    @Query("SELECT DISTINCT p FROM Projet p JOIN p.volets v WHERE v.partenaire.id = :partenaireId ORDER BY p.createdAt DESC")
    List<Projet> findByPartenaireId(@Param("partenaireId") Long partenaireId);

    long countByEntrepriseId(Long entrepriseId);

    boolean existsByEntrepriseIdAndCode(Long entrepriseId, String code);

    @Query("SELECT p.code FROM Projet p WHERE p.entreprise.id = :entrepriseId AND p.code IS NOT NULL")
    List<String> findCodesByEntrepriseId(@Param("entrepriseId") Long entrepriseId);

    @Query("SELECT COUNT(p) FROM Projet p WHERE p.modeleId = :modeleId")
    long countByModeleId(@Param("modeleId") Long modeleId);
}
