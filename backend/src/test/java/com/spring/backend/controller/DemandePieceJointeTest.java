package com.spring.backend.controller;

import com.spring.backend.dto.demande.DemandePieceJointeResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.DemandePieceJointeService;
import com.spring.backend.service.DemandeService;
import com.spring.backend.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class DemandePieceJointeTest {
    @Mock DemandeService demandeService;
    @Mock DemandePieceJointeService pieceService;
    @Mock UtilisateurRepository utilisateurRepository;
    @Mock JwtService jwtService;
    MockMvc mockMvc;

    @BeforeEach void setUp() {
        Utilisateur client = Utilisateur.builder().id(10L).role("CLIENT").email("client@test.ma").build();
        when(jwtService.validateToken("token")).thenReturn(true);
        when(jwtService.extractEmail("token")).thenReturn("client@test.ma");
        when(utilisateurRepository.findByEmail("client@test.ma")).thenReturn(Optional.of(client));
        mockMvc = MockMvcBuilders.standaloneSetup(new DemandeController(demandeService, utilisateurRepository, jwtService, pieceService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver()).build();
    }

    @Test void uploadOk() throws Exception {
        when(pieceService.upload(any(Utilisateur.class), eq(8L), any()))
                .thenReturn(DemandePieceJointeResponse.builder().id(4L).nom("brief.pdf").taille(12L).build());
        mockMvc.perform(multipart("/api/demandes/8/pieces-jointes")
                        .file(new MockMultipartFile("file", "brief.pdf", "application/pdf", new byte[]{1}))
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isCreated());
    }

    @Test void clientEtrangerObtient403() throws Exception {
        when(pieceService.upload(any(Utilisateur.class), eq(8L), any())).thenThrow(new SecurityException("Accès refusé"));
        mockMvc.perform(multipart("/api/demandes/8/pieces-jointes")
                        .file(new MockMultipartFile("file", "brief.pdf", "application/pdf", new byte[]{1}))
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
    }

    @Test void fichierTropGrosObtient400() throws Exception {
        when(pieceService.upload(any(Utilisateur.class), eq(8L), any())).thenThrow(new IllegalArgumentException("Le fichier dépasse 10 Mo."));
        mockMvc.perform(multipart("/api/demandes/8/pieces-jointes")
                        .file(new MockMultipartFile("file", "brief.pdf", "application/pdf", new byte[]{1}))
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isBadRequest());
    }
}
