package com.spring.backend.controller;

import com.spring.backend.dto.reunion.CreateReunionRequest;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.DocumentService;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.ProjectService;
import com.spring.backend.service.ReunionService;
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
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Cas 403 principaux de l'espace client : vérifie que les refus d'autorisation
 * remontent bien un HTTP 403 (et non 500 / 400) depuis les controllers projet,
 * document et réunion.
 */
@ExtendWith(MockitoExtension.class)
class ClientAccessForbiddenTest {

    @Mock
    private ProjectService projectService;
    @Mock
    private DocumentService documentService;
    @Mock
    private ReunionService reunionService;
    @Mock
    private UtilisateurRepository utilisateurRepository;
    @Mock
    private JwtService jwtService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        Utilisateur client = Utilisateur.builder()
                .id(7L)
                .email("client@cbe.ma")
                .role("CLIENT")
                .build();

        lenient().when(jwtService.validateToken("token")).thenReturn(true);
        lenient().when(jwtService.extractEmail("token")).thenReturn("client@cbe.ma");
        lenient().when(utilisateurRepository.findByEmail("client@cbe.ma")).thenReturn(Optional.of(client));

        mockMvc = MockMvcBuilders.standaloneSetup(
                        new ProjectController(projectService, utilisateurRepository, jwtService),
                        new DocumentController(documentService, utilisateurRepository, jwtService),
                        new ReunionController(reunionService, documentService, utilisateurRepository, jwtService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    @Test
    void projet_non_rattache_au_client_renvoie_403_sur_la_liste_des_taches() throws Exception {
        when(projectService.getTasksForVolet(eq(1L), eq(3L), any(Utilisateur.class)))
                .thenThrow(new SecurityException("Accès non autorisé à ce projet."));

        mockMvc.perform(get("/api/projects/1/volets/3/tasks").header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
    }

    @Test
    void client_ne_peut_pas_changer_le_statut_d_une_tache_qui_n_est_pas_la_sienne() throws Exception {
        when(projectService.updateTaskStatus(eq(5L), eq("TERMINEE"), any(Utilisateur.class)))
                .thenThrow(new SecurityException("Vous ne pouvez modifier que le statut de vos propres tâches."));

        mockMvc.perform(patch("/api/projects/tasks/5/status")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"TERMINEE\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void client_ne_peut_pas_creer_de_tache() throws Exception {
        when(projectService.createTask(eq(1L), eq(2L), any(), any(Utilisateur.class)))
                .thenThrow(new SecurityException("Les clients ne sont pas autorisés à créer des tâches directes."));

        mockMvc.perform(post("/api/projects/1/volets/2/tasks")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Test\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void client_ne_peut_pas_planifier_de_reunion() throws Exception {
        when(reunionService.createReunion(any(Utilisateur.class), any(CreateReunionRequest.class)))
                .thenThrow(new SecurityException("La planification de réunion est réservée à l'équipe CBE."));

        mockMvc.perform(post("/api/reunions")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void client_ne_peut_pas_modifier_ni_annuler_une_reunion() throws Exception {
        doThrow(new SecurityException("L'annulation de réunion est réservée à l'équipe CBE."))
                .when(reunionService).deleteReunion(any(Utilisateur.class), eq(12L));

        mockMvc.perform(delete("/api/reunions/12").header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
    }

    @Test
    void client_ne_supprime_que_ses_propres_documents() throws Exception {
        doThrow(new SecurityException("Vous ne pouvez supprimer que vos propres documents."))
                .when(documentService).softDelete(any(Utilisateur.class), eq(9L));

        mockMvc.perform(delete("/api/documents/9").header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
    }
}
