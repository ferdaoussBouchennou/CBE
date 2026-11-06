package com.spring.backend.controller;

import com.spring.backend.dto.project.TaskCreateRequest;
import com.spring.backend.dto.project.TaskResponseDto;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.ProjectService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Création de tâche par l'entreprise (BLOC A) : les refus doivent remonter en
 * 403 (droits) ou 400 (règle métier), jamais en 500.
 * Aucune base de données : service mocké via standaloneSetup.
 */
@ExtendWith(MockitoExtension.class)
class TacheCreationAccessTest {

    @Mock
    private ProjectService projectService;
    @Mock
    private UtilisateurRepository utilisateurRepository;
    @Mock
    private JwtService jwtService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        Utilisateur user = Utilisateur.builder()
                .id(1L)
                .email("admin@cbe.ma")
                .role("ENTREPRISE")
                .build();

        lenient().when(jwtService.validateToken("token")).thenReturn(true);
        lenient().when(jwtService.extractEmail("token")).thenReturn("admin@cbe.ma");
        lenient().when(utilisateurRepository.findByEmail("admin@cbe.ma")).thenReturn(Optional.of(user));

        mockMvc = MockMvcBuilders.standaloneSetup(
                        new ProjectController(projectService, utilisateurRepository, jwtService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    @Test
    void un_client_ne_peut_pas_creer_de_tache() throws Exception {
        when(projectService.createTask(eq(1L), eq(2L), any(TaskCreateRequest.class), any(Utilisateur.class)))
                .thenThrow(new SecurityException("Seuls l'Admin et le Manager assigné peuvent créer une tâche."));

        mockMvc.perform(post("/api/projects/1/volets/2/tasks")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Relire le cahier des charges\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void un_responsable_non_interlocuteur_du_volet_renvoie_400() throws Exception {
        when(projectService.createTask(eq(1L), eq(2L), any(TaskCreateRequest.class), any(Utilisateur.class)))
                .thenThrow(new IllegalArgumentException(
                        "Le responsable doit être l'interlocuteur du volet sélectionné."));

        mockMvc.perform(post("/api/projects/1/volets/2/tasks")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Relire\",\"responsableId\":999}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void une_echeance_passee_renvoie_400() throws Exception {
        when(projectService.createTask(eq(1L), eq(2L), any(TaskCreateRequest.class), any(Utilisateur.class)))
                .thenThrow(new IllegalArgumentException("L'échéance ne peut pas être dans le passé."));

        mockMvc.perform(post("/api/projects/1/volets/2/tasks")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Relire\",\"dateEcheance\":\"2000-01-01\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void un_projet_cloture_empeche_la_creation_400() throws Exception {
        when(projectService.createTask(eq(1L), eq(2L), any(TaskCreateRequest.class), any(Utilisateur.class)))
                .thenThrow(new IllegalStateException(
                        "Ce projet est clôturé : aucune création de tâche n'est autorisée."));

        mockMvc.perform(post("/api/projects/1/volets/2/tasks")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Relire\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void un_manager_assigne_cree_une_tache() throws Exception {
        TaskResponseDto created = TaskResponseDto.builder()
                .id(50L)
                .projetId(1L)
                .voletId(2L)
                .titre("Relire le cahier des charges")
                .statut("A_FAIRE")
                .priorite("HAUTE")
                .responsableId(42L)
                .responsableNom("Client CBE")
                .build();
        when(projectService.createTask(eq(1L), eq(2L), any(TaskCreateRequest.class), any(Utilisateur.class)))
                .thenReturn(created);

        mockMvc.perform(post("/api/projects/1/volets/2/tasks")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Relire le cahier des charges\",\"priorite\":\"HAUTE\"}"))
                .andExpect(status().isCreated());
    }
}
