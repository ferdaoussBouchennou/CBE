package com.spring.backend.controller;

import com.spring.backend.dto.demande.CreateDemandeRequest;
import com.spring.backend.dto.demande.DemandeConversionRequest;
import com.spring.backend.dto.demande.DemandeResponse;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Conversion d'une demande « nouveau projet » en projet (section 6) et
 * validation du rattachement d'une demande d'évolution (Q1).
 * Aucune base de données : service mocké via standaloneSetup.
 */
@ExtendWith(MockitoExtension.class)
class DemandeConversionTest {

    @Mock
    private DemandeService demandeService;
    @Mock
    private UtilisateurRepository utilisateurRepository;
    @Mock
    private JwtService jwtService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        Utilisateur admin = Utilisateur.builder()
                .id(1L)
                .email("admin@cbe.ma")
                .role("ENTREPRISE")
                .build();

        lenient().when(jwtService.validateToken("token")).thenReturn(true);
        lenient().when(jwtService.extractEmail("token")).thenReturn("admin@cbe.ma");
        lenient().when(utilisateurRepository.findByEmail("admin@cbe.ma")).thenReturn(Optional.of(admin));

        mockMvc = MockMvcBuilders.standaloneSetup(
                        new DemandeController(demandeService, utilisateurRepository, jwtService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    @Test
    void un_client_ne_peut_pas_convertir_une_demande() throws Exception {
        when(demandeService.convertir(any(Utilisateur.class), eq(10L), any()))
                .thenThrow(new SecurityException("La conversion d'une demande en projet est réservée à l'équipe CBE."));

        mockMvc.perform(post("/api/demandes/10/convertir")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void une_demande_deja_convertie_renvoie_409() throws Exception {
        when(demandeService.convertir(any(Utilisateur.class), eq(11L), any()))
                .thenThrow(new IllegalStateException("Cette demande a déjà été convertie en projet."));

        mockMvc.perform(post("/api/demandes/11/convertir")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict());
    }

    @Test
    void une_demande_non_acceptee_ou_evolution_renvoie_400() throws Exception {
        when(demandeService.convertir(any(Utilisateur.class), eq(12L), any()))
                .thenThrow(new IllegalArgumentException("Seule une demande acceptée peut être convertie en projet."));

        mockMvc.perform(post("/api/demandes/12/convertir")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void un_admin_convertit_une_demande_acceptee() throws Exception {
        DemandeResponse converted = DemandeResponse.builder()
                .id(13L)
                .titre("Refonte du portail client")
                .statut("CONVERTIE_EN_PROJET")
                .type("NOUVEAU_PROJET")
                .projetCreeId(99L)
                .projetCreeCode("PRJ-099")
                .projetCreeNom("Refonte du portail client")
                .build();
        when(demandeService.convertir(any(Utilisateur.class), eq(13L), any(DemandeConversionRequest.class)))
                .thenReturn(converted);

        mockMvc.perform(post("/api/demandes/13/convertir")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Refonte du portail client\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void une_evolution_sans_projet_renvoie_400() throws Exception {
        when(demandeService.create(any(Utilisateur.class), any(CreateDemandeRequest.class)))
                .thenThrow(new IllegalArgumentException("Le projet est obligatoire pour une demande d'évolution."));

        mockMvc.perform(post("/api/demandes")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Ajout d'un module\",\"type\":\"EVOLUTION\"}"))
                .andExpect(status().isBadRequest());
    }
}
