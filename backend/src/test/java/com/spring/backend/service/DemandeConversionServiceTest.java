package com.spring.backend.service;

import com.spring.backend.dto.demande.DemandeConversionRequest;
import com.spring.backend.entity.DemandeProjet;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DemandeConversionServiceTest {
    @Mock DemandeProjetRepository demandeProjetRepository;
    @Mock DemandePieceJointeRepository demandePieceJointeRepository;
    @Mock ReunionRepository reunionRepository;
    @Mock ReunionParticipantRepository reunionParticipantRepository;
    @Mock ProjetRepository projetRepository;
    @Mock VoletRepository voletRepository;
    @Mock TacheRepository tacheRepository;
    @Mock ProjectService projectService;
    @Mock JournalAuditService journalAuditService;
    @Mock DocumentService documentService;

    @InjectMocks DemandeService demandeService;

    @Test
    void conversionSansManagerEstRefuseeAvantCreationDuProjet() {
        Entreprise entreprise = Entreprise.builder().id(1L).build();
        Utilisateur admin = Utilisateur.builder().id(2L).role("ENTREPRISE").profil("ADMIN").entreprise(entreprise).build();
        Utilisateur client = Utilisateur.builder().id(3L).build();
        DemandeProjet demande = DemandeProjet.builder()
                .id(10L).entreprise(entreprise).client(client).titre("Projet test")
                .statut("ACCEPTEE").type("NOUVEAU_PROJET").build();
        when(demandeProjetRepository.findByIdAndEntrepriseId(10L, 1L)).thenReturn(Optional.of(demande));

        assertThrows(IllegalArgumentException.class,
                () -> demandeService.convertir(admin, 10L, new DemandeConversionRequest()));

        verify(projectService, never()).createProject(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.eq(admin));
    }

    @Test
    void conversionRefuseUneEcheanceAvantLaDateDeDebut() {
        Entreprise entreprise = Entreprise.builder().id(1L).build();
        Utilisateur admin = Utilisateur.builder().id(2L).role("ENTREPRISE").profil("ADMIN").entreprise(entreprise).build();
        Utilisateur client = Utilisateur.builder().id(3L).build();
        DemandeProjet demande = DemandeProjet.builder()
                .id(10L).entreprise(entreprise).client(client).titre("Projet test")
                .statut("ACCEPTEE").type("NOUVEAU_PROJET").build();
        when(demandeProjetRepository.findByIdAndEntrepriseId(10L, 1L)).thenReturn(Optional.of(demande));
        DemandeConversionRequest request = new DemandeConversionRequest();
        request.setManagerId(5L);
        request.setDateDebut(LocalDate.of(2026, 11, 10));
        request.setDateEcheance(LocalDate.of(2026, 11, 9));

        assertThrows(IllegalArgumentException.class, () -> demandeService.convertir(admin, 10L, request));

        verify(projectService, never()).createProject(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.eq(admin));
    }
}
