package com.spring.backend.controller;

import com.spring.backend.dto.demande.DemandeResponse;
import com.spring.backend.dto.demande.UpdateDemandeStatusRequest;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.DemandeService;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.DemandePieceJointeService;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Traitement des demandes par type : droits par rôle/type. Aucune base : service
 * mocké via standaloneSetup.
 */
@ExtendWith(MockitoExtension.class)
class DemandeTraitementTest {

    @Mock
    private DemandeService demandeService;
    @Mock
    private UtilisateurRepository utilisateurRepository;
    @Mock
    private JwtService jwtService;
    @Mock
    private DemandePieceJointeService demandePieceJointeService;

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
                        new DemandeController(demandeService, utilisateurRepository, jwtService, demandePieceJointeService))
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

}
