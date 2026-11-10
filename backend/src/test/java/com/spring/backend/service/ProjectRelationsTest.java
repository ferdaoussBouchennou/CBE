package com.spring.backend.service;

import com.spring.backend.dto.project.ProjectCreateRequest;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import jakarta.validation.constraints.NotNull;
import java.lang.reflect.Field;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProjectRelationsTest {

    @Mock ProjetRepository projetRepository;
    @Mock VoletRepository voletRepository;
    @Mock WorkflowEtapeRepository workflowEtapeRepository;
    @Mock UtilisateurRepository utilisateurRepository;
    @Mock TacheRepository tacheRepository;
    @Mock EchangeEvenementRepository echangeEvenementRepository;
    @Mock WorkflowInstanceRepository workflowInstanceRepository;
    @Mock WorkflowModeleRepository workflowModeleRepository;
    @Mock ObjectMapper objectMapper;
    @Mock org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;
    @Mock JournalAuditService journalAuditService;
    @InjectMocks ProjectService projectService;

    private Utilisateur user(long id, String role, String profil, Entreprise company) {
        return Utilisateur.builder().id(id).email(id + "@example.test").role(role).profil(profil)
                .nom("Nom" + id).prenom("Prenom" + id).entreprise(company).actif(true).build();
    }

    @Test
    void managerCanBeAssignedToManyProjectsAndProjectsCanHaveSeveralManagersOrNone() {
        Entreprise company = Entreprise.builder().id(1L).build();
        Utilisateur manager = user(1, "ENTREPRISE", "MANAGER", company);
        Utilisateur second = user(2, "ENTREPRISE", "MANAGER", manager.getEntreprise());
        Projet first = Projet.builder().managers(new ArrayList<>(List.of(manager, second))).build();
        Projet secondProject = Projet.builder().managers(new ArrayList<>(List.of(manager))).build();
        Projet unassigned = Projet.builder().managers(new ArrayList<>()).build();

        assertTrue(first.hasManager(manager.getId()));
        assertTrue(first.hasManager(second.getId()));
        assertTrue(secondProject.hasManager(manager.getId()));
        assertFalse(unassigned.hasManager(manager.getId()));
    }

    @Test
    void clientCanBelongToSeveralProjectsButEachProjectStoresOnlyOneClient() {
        Utilisateur client = user(3, "CLIENT", null, Entreprise.builder().id(1L).build());
        Projet first = Projet.builder().client(client).build();
        Projet second = Projet.builder().client(client).build();

        assertSame(client, first.getClient());
        assertSame(client, second.getClient());
        assertEquals(Utilisateur.class, field("client", Projet.class).getType());
        assertTrue(field("clientId", ProjectCreateRequest.class).isAnnotationPresent(NotNull.class));
        assertThrows(NoSuchFieldException.class, () -> ProjectCreateRequest.class.getDeclaredField("clientIds"));
    }

    @Test
    void partnerAssociationsUseDistinctVoletsAndRemovalImmediatelyRevokesAccess() {
        Entreprise company = Entreprise.builder().id(1L).build();
        Utilisateur partner = user(4, "PARTENAIRE", null, company);
        Utilisateur other = user(5, "PARTENAIRE", null, company);
        Projet first = project(company, partner, other);
        Projet second = project(company, partner);
        second.setId(31L);

        assertEquals(2, first.getVolets().size());
        assertEquals(1, second.getVolets().size());
        assertDoesNotThrow(() -> projectService.verifyAccess(first, partner));
        assertDoesNotThrow(() -> projectService.verifyAccess(second, partner));
        Projet unrelated = project(company, other);
        unrelated.setId(32L);
        assertThrows(SecurityException.class, () -> projectService.verifyAccess(unrelated, partner));
        assertThrows(SecurityException.class, () -> projectService.verifyAccess(first, user(7, "PARTENAIRE", null, company)));
        first.getVolets().get(0).setStatut("FERME");
        assertThrows(SecurityException.class, () -> projectService.verifyAccess(first, partner));
    }

    @Test
    void removingManagerImmediatelyRevokesProjectAccess() {
        Entreprise company = Entreprise.builder().id(1L).build();
        Utilisateur manager = user(6, "ENTREPRISE", "MANAGER", company);
        Projet project = Projet.builder().entreprise(company).managers(new ArrayList<>(List.of(manager))).build();
        assertDoesNotThrow(() -> projectService.verifyAccess(project, manager));
        project.getManagers().clear();
        assertThrows(SecurityException.class, () -> projectService.verifyAccess(project, manager));
    }

    @Test
    void duplicateManagerOnProjectIsRejectedByServer() {
        Entreprise company = Entreprise.builder().id(1L).build();
        Utilisateur admin = user(10, "ENTREPRISE", "ADMIN", company);
        Projet project = Projet.builder().id(20L).entreprise(company).managers(new ArrayList<>()).build();
        when(projetRepository.findByIdAndEntrepriseId(20L, company.getId())).thenReturn(Optional.of(project));
        var request = new com.spring.backend.dto.project.ProjectAssignmentRequest();
        request.setManagerIds(List.of(11L, 11L));
        request.setPartnerIds(List.of());

        assertThrows(IllegalArgumentException.class, () -> projectService.updateProjectAssignments(20L, request, admin));
        verify(utilisateurRepository, never()).findByIdAndEntrepriseIdAndProfil(any(), any(), any());
    }

    @Test
    void duplicatePartnerOnProjectIsRejectedByServer() {
        Entreprise company = Entreprise.builder().id(1L).build();
        Utilisateur admin = user(10, "ENTREPRISE", "ADMIN", company);
        Projet project = Projet.builder().id(20L).entreprise(company).managers(new ArrayList<>()).build();
        when(projetRepository.findByIdAndEntrepriseId(20L, company.getId())).thenReturn(Optional.of(project));
        var request = new com.spring.backend.dto.project.ProjectAssignmentRequest();
        request.setManagerIds(List.of());
        request.setPartnerIds(List.of(13L, 13L));

        assertThrows(IllegalArgumentException.class, () -> projectService.updateProjectAssignments(20L, request, admin));
        verify(utilisateurRepository, never()).findByIdAndEntrepriseIdAndRole(any(), any(), eq("PARTENAIRE"));
    }

    @Test
    void duplicatePartnerInProjectCreationIsRejectedAndMissingClientIsRejected() {
        Entreprise company = Entreprise.builder().id(1L).build();
        Utilisateur admin = user(10, "ENTREPRISE", "ADMIN", company);
        Utilisateur client = user(12, "CLIENT", null, company);
        when(utilisateurRepository.findByIdAndEntrepriseIdAndRole(12L, company.getId(), "CLIENT"))
                .thenReturn(Optional.of(client));
        when(projetRepository.existsByEntrepriseIdAndCode(company.getId(), "PRJ-123")).thenReturn(false);
        Utilisateur partner = user(13, "PARTENAIRE", null, company);
        when(utilisateurRepository.findByIdAndEntrepriseIdAndRole(13L, company.getId(), "PARTENAIRE"))
                .thenReturn(Optional.of(partner));
        ProjectCreateRequest duplicatePartners = ProjectCreateRequest.builder().nom("Projet test").code("PRJ-123")
                .clientId(12L).partnerIds(List.of(13L, 13L)).managerIds(List.of()).build();

        assertThrows(IllegalArgumentException.class, () -> projectService.createProject(duplicatePartners, admin));
        ProjectCreateRequest noClient = ProjectCreateRequest.builder().nom("Projet sans client").build();
        assertThrows(IllegalArgumentException.class, () -> projectService.createProject(noClient, admin));
        verify(projetRepository, never()).save(any(Projet.class));
    }

    @Test
    void removingPartnerClosesVoletAndReassociationReopensSameHistory() {
        Entreprise company = Entreprise.builder().id(1L).build();
        Utilisateur admin = user(10, "ENTREPRISE", "ADMIN", company);
        Utilisateur partner = user(13, "PARTENAIRE", null, company);
        Projet project = project(company, partner);
        project.setId(20L);
        Volet historicVolet = project.getVolets().get(0);
        historicVolet.setPartenaireActifId(partner.getId());
        when(projetRepository.findByIdAndEntrepriseId(20L, company.getId())).thenReturn(Optional.of(project));
        when(projetRepository.save(any(Projet.class))).thenAnswer(call -> call.getArgument(0));
        when(voletRepository.findAllByProjetIdAndType(20L, "PARTENAIRE")).thenAnswer(call -> project.getVolets());
        when(utilisateurRepository.findByIdAndEntrepriseIdAndRole(partner.getId(), company.getId(), "PARTENAIRE"))
                .thenReturn(Optional.of(partner));
        when(voletRepository.findFirstByProjetIdAndPartenaireIdOrderByCreatedAtDesc(20L, partner.getId()))
                .thenReturn(Optional.of(historicVolet));
        when(echangeEvenementRepository.findByVoletIdOrderByCreatedAtAsc(any())).thenReturn(List.of());
        when(tacheRepository.findByVoletIdOrderByCreatedAtDesc(any())).thenReturn(List.of());
        var request = new com.spring.backend.dto.project.ProjectAssignmentRequest();
        request.setManagerIds(List.of());
        request.setPartnerIds(List.of());

        projectService.updateProjectAssignments(20L, request, admin);
        assertEquals("FERME", historicVolet.getStatut());
        assertNull(historicVolet.getPartenaireActifId());
        assertNotNull(historicVolet.getClosedAt());
        assertThrows(SecurityException.class, () -> projectService.verifyAccess(project, partner));

        request.setPartnerIds(List.of(partner.getId()));
        when(voletRepository.findFirstByProjetIdAndPartenaireIdAndStatutOrderByCreatedAtDesc(20L, partner.getId(), "ACTIF"))
                .thenReturn(Optional.empty());
        projectService.updateProjectAssignments(20L, request, admin);
        assertSame(historicVolet, project.getVolets().get(0));
        assertEquals("ACTIF", historicVolet.getStatut());
        assertNull(historicVolet.getClosedAt());
        assertEquals(partner.getId(), historicVolet.getPartenaireActifId());
        assertDoesNotThrow(() -> projectService.verifyAccess(project, partner));
    }

    private Projet project(Entreprise company, Utilisateur... partners) {
        Projet project = Projet.builder().id(30L).entreprise(company).managers(new ArrayList<>()).volets(new ArrayList<>()).build();
        for (Utilisateur partner : partners) {
            project.addVolet(Volet.builder().id((long) project.getVolets().size() + 40)
                    .type("PARTENAIRE").partenaire(partner).statut("ACTIF").build());
        }
        return project;
    }

    private Field field(String name, Class<?> type) {
        try { return type.getDeclaredField(name); }
        catch (NoSuchFieldException e) { throw new AssertionError(e); }
    }
}
