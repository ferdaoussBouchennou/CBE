package com.spring.backend.controller;

import com.spring.backend.dto.message.ConversationResponse;
import com.spring.backend.dto.message.CreateMessageRequest;
import com.spring.backend.dto.message.MessageResponse;
import com.spring.backend.dto.message.UpdateMessageRequest;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.MessageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Messages côté entreprise (BLOC C) : droits d'accès aux fils par volet, envoi,
 * compteur de non lus et suppression réservée à l'admin.
 * Aucune base : service mocké via standaloneSetup.
 */
@ExtendWith(MockitoExtension.class)
class MessageEntrepriseAccessTest {

    @Mock
    private MessageService messageService;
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
                        new MessageController(messageService, utilisateurRepository, jwtService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    @Test
    void un_client_ne_peut_pas_lister_les_conversations_entreprise_403() throws Exception {
        when(messageService.listConversationsEntreprise(any(Utilisateur.class)))
                .thenThrow(new SecurityException("Accès réservé à l'équipe entreprise."));

        mockMvc.perform(get("/api/messages/entreprise/conversations")
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
    }

    @Test
    void un_manager_non_assigne_ne_peut_pas_lire_un_fil_403() throws Exception {
        when(messageService.getMessagesByVolet(eq(5L), any(Utilisateur.class)))
                .thenThrow(new SecurityException("Accès non autorisé à ce projet (vous n'êtes pas assigné)."));

        mockMvc.perform(get("/api/messages/entreprise/volet/5")
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
    }

    @Test
    void un_manager_assigne_peut_lister_ses_conversations() throws Exception {
        ConversationResponse conv = ConversationResponse.builder()
                .projetId(1L)
                .projetNom("Portail client")
                .voletId(2L)
                .voletType("CLIENT")
                .interlocuteurNom("Client CBE")
                .nonLus(2L)
                .build();
        when(messageService.listConversationsEntreprise(any(Utilisateur.class)))
                .thenReturn(List.of(conv));

        mockMvc.perform(get("/api/messages/entreprise/conversations")
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].voletId").value(2))
                .andExpect(jsonPath("$[0].nonLus").value(2));
    }

    @Test
    void l_envoi_d_un_message_sur_un_fil_est_accepte() throws Exception {
        MessageResponse resp = MessageResponse.builder()
                .id(90L)
                .projetId(1L)
                .voletId(2L)
                .contenu("Bonjour, où en est-on ?")
                .build();
        when(messageService.createMessageForVolet(eq(2L), any(CreateMessageRequest.class), any(Utilisateur.class)))
                .thenReturn(resp);

        mockMvc.perform(post("/api/messages/entreprise/volet/2")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contenu\":\"Bonjour, où en est-on ?\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void le_compteur_de_non_lus_est_retourne() throws Exception {
        when(messageService.countNonLusEntreprise(any(Utilisateur.class))).thenReturn(3L);

        mockMvc.perform(get("/api/messages/entreprise/non-lus")
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nonLus").value(3));
    }

    @Test
    void la_suppression_par_un_non_admin_renvoie_403() throws Exception {
        org.mockito.Mockito.doThrow(new SecurityException(
                        "Seul l'auteur ou l'administrateur peut supprimer ce message."))
                .when(messageService).supprimerMessage(eq(42L), any(Utilisateur.class), eq(null));

        mockMvc.perform(delete("/api/messages/entreprise/42")
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isForbidden());
    }

    @Test
    void modifier_message_route_retourne_200() throws Exception {
        when(messageService.modifierMessage(eq(42L), any(UpdateMessageRequest.class), any(Utilisateur.class)))
                .thenReturn(MessageResponse.builder().id(42L).contenu("modifié").build());
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/messages/42")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contenu\":\"modifié\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contenu").value("modifié"));
    }

    @Test
    void message_inexistant_retourne_404() throws Exception {
        when(messageService.modifierMessage(eq(404L), any(UpdateMessageRequest.class), any(Utilisateur.class)))
                .thenThrow(new IllegalArgumentException("Message introuvable."));
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/messages/404")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contenu\":\"x\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Message introuvable."));
    }

    @Test
    void admin_peut_supprimer_via_route_compatible_et_recoit_200() throws Exception {
        Utilisateur admin = Utilisateur.builder().id(1L).email("admin@cbe.ma")
                .role("ENTREPRISE").profil("ADMIN").build();
        when(jwtService.extractEmail("token")).thenReturn("admin@cbe.ma");
        when(utilisateurRepository.findByEmail("admin@cbe.ma")).thenReturn(Optional.of(admin));
        mockMvc.perform(delete("/api/messages/42").header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motif\":\"modération\"}"))
                .andExpect(status().isOk());
        verify(messageService).supprimerMessage(42L, admin, "modération");
    }

    @Test
    void admin_ne_peut_pas_envoyer_un_message_403() throws Exception {
        Utilisateur admin = Utilisateur.builder().id(1L).email("admin@cbe.ma")
                .role("ENTREPRISE").profil("ADMIN").build();
        when(jwtService.extractEmail("token")).thenReturn("admin@cbe.ma");
        when(utilisateurRepository.findByEmail("admin@cbe.ma")).thenReturn(Optional.of(admin));
        when(messageService.createMessageForVolet(eq(2L), any(CreateMessageRequest.class), eq(admin)))
                .thenThrow(new SecurityException("L'administrateur consulte les fils en lecture seule."));

        mockMvc.perform(post("/api/messages/entreprise/volet/2")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contenu\":\"interdit\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void modifier_le_message_d_un_autre_retourne_403() throws Exception {
        when(messageService.modifierMessage(eq(42L), any(UpdateMessageRequest.class), any(Utilisateur.class)))
                .thenThrow(new SecurityException("Seul l'auteur peut modifier ce message."));
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/messages/42")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contenu\":\"interdit\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void un_fil_sans_message_renvoie_200_avec_liste_vide() throws Exception {
        when(messageService.getMessagesByVolet(eq(8L), any(Utilisateur.class)))
                .thenReturn(List.of());

        mockMvc.perform(get("/api/messages/entreprise/volet/8")
                        .header("Authorization", "Bearer token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$").isEmpty());
    }
}
