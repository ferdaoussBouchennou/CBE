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

    @Query("SELECT DISTINCT p FROM Projet p JOIN p.volets v WHERE p.client.id = :clientId AND v.type = 'CLIENT' AND v.statut = 'ACTIF' ORDER BY p.createdAt DESC")
    List<Projet> findByClientIdOrderByCreatedAtDesc(@Param("clientId") Long clientId);

    @Query("SELECT DISTINCT p FROM Projet p JOIN p.volets v WHERE p.client.id = :clientId AND p.entreprise.id = :entrepriseId AND v.type = 'CLIENT' AND v.statut = 'ACTIF' ORDER BY p.createdAt DESC")
    List<Projet> findActiveClientProjects(@Param("clientId") Long clientId, @Param("entrepriseId") Long entrepriseId);

    @Query("SELECT DISTINCT p FROM Projet p JOIN p.managers m WHERE m.id = :managerId ORDER BY p.createdAt DESC")
    List<Projet> findByManagerIdOrderByCreatedAtDesc(@Param("managerId") Long managerId);

    @Query("SELECT COUNT(DISTINCT p) FROM Projet p JOIN p.managers m WHERE m.id = :managerId")
    long countByManagerId(@Param("managerId") Long managerId);

    @Query("SELECT COUNT(p) > 0 FROM Projet p JOIN p.managers m WHERE m.id = :managerId AND p.client.id = :clientId")
    boolean existsByManagerIdAndClientId(@Param("managerId") Long managerId, @Param("clientId") Long clientId);

    @Query("SELECT DISTINCT p.client FROM Projet p JOIN p.managers m WHERE m.id = :managerId AND p.client IS NOT NULL")
    List<Utilisateur> findDistinctClientsByManagerId(@Param("managerId") Long managerId);

    @Query("SELECT DISTINCT v.partenaire FROM Volet v JOIN v.projet.managers m WHERE m.id = :managerId AND v.partenaire IS NOT NULL AND v.statut = 'ACTIF'")
    List<Utilisateur> findDistinctPartenairesByManagerId(@Param("managerId") Long managerId);

    @Query("SELECT COUNT(v) FROM Volet v JOIN v.projet.managers m WHERE m.id = :managerId AND v.partenaire.id = :partenaireId AND v.statut = 'ACTIF'")
    long countPartenaireOnManagerProjects(@Param("managerId") Long managerId, @Param("partenaireId") Long partenaireId);

    @Query("SELECT COUNT(DISTINCT p) FROM Projet p JOIN p.volets v WHERE p.client.id = :clientId AND v.type = 'CLIENT' AND v.statut = 'ACTIF'")
    long countByClientId(@Param("clientId") Long clientId);

    @Query("SELECT COUNT(DISTINCT p) FROM Projet p JOIN p.volets v WHERE v.partenaire.id = :partenaireId AND v.type = 'PARTENAIRE' AND v.statut = 'ACTIF'")
    long countByPartenaireId(@Param("partenaireId") Long partenaireId);

    @Query("SELECT DISTINCT p FROM Projet p JOIN p.volets v WHERE v.partenaire.id = :partenaireId AND v.type = 'PARTENAIRE' AND v.statut = 'ACTIF' ORDER BY p.createdAt DESC")
    List<Projet> findByPartenaireId(@Param("partenaireId") Long partenaireId);

    @Query("SELECT DISTINCT p FROM Projet p JOIN p.volets v WHERE v.partenaire.id = :partenaireId AND p.entreprise.id = :entrepriseId AND v.type = 'PARTENAIRE' AND v.statut = 'ACTIF' ORDER BY p.createdAt DESC")
    List<Projet> findActivePartnerProjects(@Param("partenaireId") Long partenaireId, @Param("entrepriseId") Long entrepriseId);

    long countByEntrepriseId(Long entrepriseId);

    boolean existsByEntrepriseIdAndCode(Long entrepriseId, String code);

    @Query("SELECT p.code FROM Projet p WHERE p.entreprise.id = :entrepriseId AND p.code IS NOT NULL")
    List<String> findCodesByEntrepriseId(@Param("entrepriseId") Long entrepriseId);

    @Query("SELECT COUNT(p) FROM Projet p WHERE p.modeleId = :modeleId")
    long countByModeleId(@Param("modeleId") Long modeleId);
}
