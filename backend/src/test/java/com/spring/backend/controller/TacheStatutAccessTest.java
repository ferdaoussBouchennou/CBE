package com.spring.backend.controller;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Changement de statut d'une tâche (BLOC D) : le client ne peut modifier que ses
 * propres tâches. 200 avec la tâche mise à jour, 403 si la tâche appartient à un
 * autre, 404 si la tâche est introuvable. Aucune base : service mocké.
 */
@ExtendWith(MockitoExtension.class)
class TacheStatutAccessTest {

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
                .id(7L)
                .email("client@cbe.ma")
                .role("CLIENT")
                .build();

        lenient().when(jwtService.validateToken("token")).thenReturn(true);
        lenient().when(jwtService.extractEmail("token")).thenReturn("client@cbe.ma");
        lenient().when(utilisateurRepository.findByEmail("client@cbe.ma")).thenReturn(Optional.of(user));

        mockMvc = MockMvcBuilders.standaloneSetup(
                        new ProjectController(projectService, utilisateurRepository, jwtService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    @Test
    void le_client_modifie_sa_propre_tache_200() throws Exception {
        TaskResponseDto updated = TaskResponseDto.builder()
                .id(50L)
                .projetId(1L)
                .voletId(2L)
                .titre("Relire le cahier des charges")
                .statut("TERMINEE")
                .responsableId(7L)
                .responsableNom("Client CBE")
                .build();
        when(projectService.updateTaskStatus(eq(50L), eq("TERMINEE"), any(Utilisateur.class)))
                .thenReturn(updated);

        mockMvc.perform(patch("/api/projects/tasks/50/status")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"TERMINEE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("TERMINEE"));
    }

    @Test
    void la_tache_d_un_autre_responsable_renvoie_403() throws Exception {
        when(projectService.updateTaskStatus(eq(50L), eq("TERMINEE"), any(Utilisateur.class)))
                .thenThrow(new SecurityException("Vous ne pouvez modifier que le statut de vos propres tâches."));

        mockMvc.perform(patch("/api/projects/tasks/50/status")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"TERMINEE\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void une_tache_introuvable_renvoie_404() throws Exception {
        when(projectService.updateTaskStatus(eq(999L), eq("EN_COURS"), any(Utilisateur.class)))
                .thenThrow(new IllegalArgumentException("Tâche introuvable ID: 999"));

        mockMvc.perform(patch("/api/projects/tasks/999/status")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"EN_COURS\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void un_statut_invalide_renvoie_400() throws Exception {
        when(projectService.updateTaskStatus(eq(50L), eq("INCONNU"), any(Utilisateur.class)))
                .thenThrow(new IllegalStateException("Statut de tâche invalide."));

        mockMvc.perform(patch("/api/projects/tasks/50/status")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"INCONNU\"}"))
                .andExpect(status().isBadRequest());
    }
}
