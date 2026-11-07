package com.spring.backend.service;

import com.spring.backend.dto.manager.CreateManagerRequest;
import com.spring.backend.dto.manager.ManagerResponse;
import com.spring.backend.dto.manager.UpdateManagerRequest;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ManagerServiceTest {

    @Mock
    private UtilisateurRepository utilisateurRepository;

    @Mock
    private ProjetRepository projetRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private AccountInvitationService accountInvitationService;

    @Mock
    private JournalAuditService journalAuditService;

    @InjectMocks
    private ManagerService managerService;

    private Entreprise entreprise;
    private Utilisateur admin;
    private Utilisateur manager;

    @BeforeEach
    void setUp() {
        entreprise = Entreprise.builder()
                .id(1L)
                .nom("CBE Tech")
                .pays("MA")
                .taille("11-50")
                .build();

        admin = Utilisateur.builder()
                .id(10L)
                .nom("El Mansouri")
                .prenom("Nadia")
                .email("admin@cbe.ma")
                .role("ENTREPRISE")
                .profil("ADMIN")
                .entreprise(entreprise)
                .actif(true)
                .build();

        manager = Utilisateur.builder()
                .id(25L)
                .nom("Amrani")
                .prenom("Sarah")
                .email("sarah.amrani@cbe.ma")
                .telephone("0611223344")
                .role("ENTREPRISE")
                .profil("MANAGER")
                .entreprise(entreprise)
                .actif(true)
                .mustChangePassword(true)
                .mdpTempExpireAt(LocalDateTime.now().plusDays(7))
                .createdBy(admin.getId())
                .build();
    }

    @Test
    void createManager_Success() {
        CreateManagerRequest req = CreateManagerRequest.builder()
                .nom("Amrani")
                .prenom("Sarah")
                .email("sarah.amrani@cbe.ma")
                .telephone("0611223344")
                .build();

        when(utilisateurRepository.existsByEmail("sarah.amrani@cbe.ma")).thenReturn(false);
        when(utilisateurRepository.save(any(Utilisateur.class))).thenAnswer(call -> {
            Utilisateur created = call.getArgument(0);
            created.setId(manager.getId());
            return created;
        });
        when(projetRepository.findByManagerIdOrderByCreatedAtDesc(manager.getId())).thenReturn(Collections.emptyList());
        when(accountInvitationService.sendInvitation(eq(admin), any(Utilisateur.class), eq("Manager"))).thenReturn(true);

        ManagerResponse resp = managerService.createManager(admin, req);

        assertNotNull(resp);
        assertEquals("Sarah", resp.getPrenom());
        assertEquals("Amrani", resp.getNom());
        assertEquals("sarah.amrani@cbe.ma", resp.getEmail());
        assertEquals("MANAGER", resp.getProfil());
        assertFalse(resp.getActif());
        assertTrue(resp.getMustChangePassword());
        assertTrue(resp.getInvitationEnvoyee());
        verify(accountInvitationService).sendInvitation(eq(admin), any(Utilisateur.class), eq("Manager"));
    }

    @Test
    void createManager_Forbidden_WhenNotAdmin() {
        Utilisateur simpleUser = Utilisateur.builder()
                .id(99L)
                .role("ENTREPRISE")
                .profil("MANAGER")
                .build();

        CreateManagerRequest req = CreateManagerRequest.builder()
                .nom("Test")
                .prenom("User")
                .build();

        assertThrows(IllegalStateException.class, () -> managerService.createManager(simpleUser, req));
    }

    @Test
    void getAllManagers_ReturnsListWithProjectsCount() {
        when(utilisateurRepository.findByEntrepriseIdAndProfilOrderByCreatedAtDesc(1L, "MANAGER"))
                .thenReturn(List.of(manager));
        Projet p = Projet.builder().id(100L).nom("Migration Cloud").build();
        when(projetRepository.findByManagerIdOrderByCreatedAtDesc(manager.getId())).thenReturn(List.of(p));

        List<ManagerResponse> result = managerService.getAllManagers(admin, null, null);

        assertEquals(1, result.size());
        assertEquals("Sarah", result.get(0).getPrenom());
        assertEquals(1, result.get(0).getNbProjets());
        assertEquals("Actif", result.get(0).getStatut());
    }

    @Test
    void updateManagerStatus_Success() {
        when(utilisateurRepository.findByIdAndEntrepriseIdAndProfil(25L, 1L, "MANAGER"))
                .thenReturn(Optional.of(manager));
        when(utilisateurRepository.save(any(Utilisateur.class))).thenReturn(manager);
        when(projetRepository.findByManagerIdOrderByCreatedAtDesc(manager.getId())).thenReturn(Collections.emptyList());

        ManagerResponse resp = managerService.updateManagerStatus(admin, 25L, false);

        assertNotNull(resp);
        assertFalse(manager.getActif());
    }
}
