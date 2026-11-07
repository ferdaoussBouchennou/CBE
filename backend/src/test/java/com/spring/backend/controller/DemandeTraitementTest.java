package com.spring.backend.controller;

import com.spring.backend.dto.demande.ConvertirTacheRequest;
import com.spring.backend.dto.demande.DemandeResponse;
import com.spring.backend.dto.demande.UpdateDemandeStatusRequest;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.DemandeService;
import com.spring.backend.service.JwtService;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Traitement des demandes par type (BLOC B) : droits par rôle/type et conversion
 * d'une évolution en tâche. Aucune base : service mocké via standaloneSetup.
 */
@ExtendWith(MockitoExtension.class)
class DemandeTraitementTest {

    @Mock
    private DemandeService demandeService;
    @Mock
    private UtilisateurRepository utilisateurRepository;
    @Mock
    private JwtService jwtService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        Utilisateur user = Utilisateur.builder()
                .id(7L)
                .email("manager@cbe.ma")
                .role("ENTREPRISE")
                .profil("MANAGER")
                .build();

        lenient().when(jwtService.validateToken("token")).thenReturn(true);
        lenient().when(jwtService.extractEmail("token")).thenReturn("manager@cbe.ma");
        lenient().when(utilisateurRepository.findByEmail("manager@cbe.ma")).thenReturn(Optional.of(user));

        mockMvc = MockMvcBuilders.standaloneSetup(
                        new DemandeController(demandeService, utilisateurRepository, jwtService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    @Test
    void un_manager_ne_peut_pas_agir_sur_une_demande_non_assignee_403() throws Exception {
        when(demandeService.updateStatut(any(Utilisateur.class), eq(20L),
                any(UpdateDemandeStatusRequest.class)))
                .thenThrow(new SecurityException(
                        "Cette demande ne concerne pas un projet qui vous est assigné."));

        mockMvc.perform(patch("/api/demandes/20/statut")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"ACCEPTEE\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void un_manager_ne_peut_pas_agir_sur_un_nouveau_projet_403() throws Exception {
        when(demandeService.updateStatut(any(Utilisateur.class), eq(21L),
                any(UpdateDemandeStatusRequest.class)))
                .thenThrow(new SecurityException("Un manager ne peut traiter qu'une demande d'évolution."));

        mockMvc.perform(patch("/api/demandes/21/statut")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"ACCEPTEE\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void un_refus_sans_motif_renvoie_400() throws Exception {
        when(demandeService.updateStatut(any(Utilisateur.class), eq(22L),
                any(UpdateDemandeStatusRequest.class)))
                .thenThrow(new IllegalArgumentException(
                        "Le motif du refus est obligatoire pour rejeter une demande."));

        mockMvc.perform(patch("/api/demandes/22/statut")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"REFUSEE\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void une_demande_deja_convertie_en_tache_renvoie_409() throws Exception {
        when(demandeService.convertirTache(any(Utilisateur.class), eq(30L), any()))
                .thenThrow(new IllegalStateException("Cette demande a déjà été convertie en tâche."));

        mockMvc.perform(post("/api/demandes/30/convertir-tache")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict());
    }

    @Test
    void convertir_un_nouveau_projet_en_tache_renvoie_400() throws Exception {
        when(demandeService.convertirTache(any(Utilisateur.class), eq(31L), any()))
                .thenThrow(new IllegalArgumentException(
                        "Seules les demandes d'évolution peuvent être converties en tâche."));

        mockMvc.perform(post("/api/demandes/31/convertir-tache")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void une_demande_non_acceptee_convertie_en_tache_renvoie_400() throws Exception {
        when(demandeService.convertirTache(any(Utilisateur.class), eq(32L), any()))
                .thenThrow(new IllegalArgumentException(
                        "Seule une demande acceptée peut être convertie en tâche."));

        mockMvc.perform(post("/api/demandes/32/convertir-tache")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void un_manager_convertit_une_evolution_acceptee_en_tache() throws Exception {
        DemandeResponse converted = DemandeResponse.builder()
                .id(33L)
                .titre("Ajout d'un module de reporting")
                .statut("CONVERTIE_EN_TACHE")
                .type("EVOLUTION")
                .projetId(5L)
                .tacheCreeeId(88L)
                .tacheCreeeTitre("Ajout d'un module de reporting")
                .build();
        when(demandeService.convertirTache(any(Utilisateur.class), eq(33L), any(ConvertirTacheRequest.class)))
                .thenReturn(converted);

        mockMvc.perform(post("/api/demandes/33/convertir-tache")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Ajout d'un module de reporting\",\"priorite\":\"HAUTE\"}"))
                .andExpect(status().isOk());
    }
}
