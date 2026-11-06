package com.spring.backend.service;

import com.spring.backend.dto.message.UpdateMessageRequest;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MessageThreadAccessTest {
    @Mock private MessageRepository messageRepository;
    @Mock private MessageLectureVoletRepository lectureRepository;
    @Mock private ProjetRepository projetRepository;
    @Mock private TacheRepository tacheRepository;
    @Mock private VoletRepository voletRepository;
    @Mock private JournalAuditService journalAuditService;
    @InjectMocks private MessageService messageService;

    private Entreprise entreprise;
    private Utilisateur manager;
    private Utilisateur autreManager;
    private Utilisateur admin;
    private Utilisateur clientA;
    private Utilisateur clientB;
    private Utilisateur partnerA;
    private Utilisateur partnerB;
    private Projet projet;
    private Projet autreProjet;
    private Volet clientThread;
    private Volet partnerThread;

    @BeforeEach
    void setUp() {
        entreprise = Entreprise.builder().id(1L).nom("CBE").build();
        manager = user(7L, "ENTREPRISE", "MANAGER", entreprise);
        autreManager = user(8L, "ENTREPRISE", "MANAGER", entreprise);
        admin = user(1L, "ENTREPRISE", "ADMIN", entreprise);
        clientA = user(20L, "CLIENT", null, entreprise);
        clientB = user(21L, "CLIENT", null, entreprise);
        partnerA = user(30L, "PARTENAIRE", null, entreprise);
        partnerB = user(31L, "PARTENAIRE", null, entreprise);
        projet = Projet.builder().id(100L).entreprise(entreprise).manager(manager).client(clientA).statut("ACTIF").build();
        autreProjet = Projet.builder().id(101L).entreprise(entreprise).manager(autreManager).client(clientB).statut("ACTIF").build();
        clientThread = Volet.builder().id(200L).projet(projet).type("CLIENT").statut("ACTIF").build();
        partnerThread = Volet.builder().id(201L).projet(projet).type("PARTENAIRE").partenaire(partnerA).statut("ACTIF").build();
    }

    @Test
    void client_a_ne_lit_ni_le_fil_du_client_b_ni_le_volet_partenaire() {
        when(voletRepository.findById(202L)).thenReturn(Optional.of(
                Volet.builder().id(202L).projet(autreProjet).type("CLIENT").build()));
        when(voletRepository.findById(201L)).thenReturn(Optional.of(partnerThread));

        assertThrows(SecurityException.class, () -> messageService.getMessagesByVolet(202L, clientA));
        assertThrows(SecurityException.class, () -> messageService.getMessagesByVolet(201L, clientA));
        verify(messageRepository, never()).findConversationHistoryByVoletId(anyLong());
    }

    @Test
    void partenaire_d_un_autre_volet_et_manager_non_assigne_sont_refuses() {
        Volet otherPartnerThread = Volet.builder().id(203L).projet(projet).type("PARTENAIRE")
                .partenaire(partnerB).statut("ACTIF").build();
        when(voletRepository.findById(201L)).thenReturn(Optional.of(partnerThread));
        when(voletRepository.findById(203L)).thenReturn(Optional.of(otherPartnerThread));
        when(voletRepository.findById(200L)).thenReturn(Optional.of(clientThread));

        assertThrows(SecurityException.class, () -> messageService.getMessagesByVolet(201L, partnerB));
        assertThrows(SecurityException.class, () -> messageService.getMessagesByVolet(203L, partnerA));
        assertThrows(SecurityException.class, () -> messageService.getMessagesByVolet(200L, autreManager));
        verify(messageRepository, never()).findConversationHistoryByVoletId(anyLong());
    }

    @Test
    void client_compte_uniquement_le_fil_client_qui_lui_appartient() {
        when(projetRepository.findById(100L)).thenReturn(Optional.of(projet));
        when(voletRepository.findByProjetId(100L)).thenReturn(List.of(clientThread, partnerThread));
        when(lectureRepository.findByUtilisateurIdAndVoletId(clientA.getId(), clientThread.getId()))
                .thenReturn(Optional.empty());
        when(messageRepository.findByVoletId(clientThread.getId())).thenReturn(List.of(
                message(1L, clientThread, manager, "réponse", LocalDateTime.now())));

        assertEquals(1L, messageService.countNonLus(100L, clientA));
        verify(messageRepository).findByVoletId(clientThread.getId());
        verify(messageRepository, never()).findByVoletId(partnerThread.getId());
    }

    @Test
    void conversations_et_compteur_manager_excluent_les_projets_hors_affectation() {
        Volet otherThread = Volet.builder().id(202L).projet(autreProjet).type("CLIENT").build();
        when(projetRepository.findByManagerIdOrderByCreatedAtDesc(manager.getId())).thenReturn(List.of(projet, autreProjet));
        when(voletRepository.findByProjetId(100L)).thenReturn(List.of(clientThread));
        when(voletRepository.findByProjetId(101L)).thenReturn(List.of(otherThread));
        when(messageRepository.findConversationHistoryByVoletId(200L)).thenReturn(List.of());
        when(lectureRepository.findByUtilisateurIdAndVoletId(manager.getId(), 200L)).thenReturn(Optional.empty());
        when(messageRepository.findByVoletId(200L)).thenReturn(List.of());

        assertEquals(1, messageService.listConversationsEntreprise(manager).size());
        assertEquals(0L, messageService.countNonLusEntreprise(manager));
        verify(messageRepository, never()).findConversationHistoryByVoletId(202L);
        verify(messageRepository, never()).findByVoletId(202L);
    }

    @Test
    void admin_lit_mais_ne_peut_pas_envoyer() {
        when(voletRepository.findById(200L)).thenReturn(Optional.of(clientThread));
        when(lectureRepository.findByUtilisateurIdAndVoletId(admin.getId(), 200L)).thenReturn(Optional.empty());
        when(messageRepository.findConversationHistoryByVoletId(200L)).thenReturn(List.of());
        assertTrue(messageService.getMessagesByVolet(200L, admin).isEmpty());
        assertThrows(SecurityException.class, () -> messageService.createMessageForVolet(200L,
                createRequest("interdit"), admin));
        verify(messageRepository, never()).save(any(Message.class));
    }

    @Test
    void auteur_modifie_et_audit_ancien_nouveau_contenu() {
        Message original = message(9L, clientThread, manager, "ancien", LocalDateTime.now().minusMinutes(2));
        when(messageRepository.findById(9L)).thenReturn(Optional.of(original));
        when(messageRepository.save(original)).thenReturn(original);
        UpdateMessageRequest request = new UpdateMessageRequest();
        request.setContenu("nouveau");

        var result = messageService.modifierMessage(9L, request, manager);

        assertEquals("nouveau", result.getContenu());
        assertNotNull(result.getEditedAt());
        verify(journalAuditService).logUserAction(eq(manager), eq(100L), eq(200L), eq("MESSAGE_MODIFIE"),
                eq("MESSAGE"), eq(9L), argThat(details -> details.contains("ancien") && details.contains("nouveau")
                        && details.contains("MANAGER")));
    }

    @Test
    void autre_utilisateur_ne_modifie_pas_et_aucun_audit_n_est_cree() {
        Message original = message(9L, clientThread, clientA, "privé", LocalDateTime.now());
        when(messageRepository.findById(9L)).thenReturn(Optional.of(original));
        UpdateMessageRequest request = new UpdateMessageRequest();
        request.setContenu("changement");

        assertThrows(SecurityException.class, () -> messageService.modifierMessage(9L, request, manager));
        verify(journalAuditService, never()).logUserAction(any(), any(), any(), anyString(), anyString(), any(), anyString());
    }

    @Test
    void auteur_supprime_et_admin_moderateur_supprime_avec_audit() {
        Message own = message(9L, clientThread, clientA, "contenu auteur", LocalDateTime.now());
        when(messageRepository.findById(9L)).thenReturn(Optional.of(own));
        when(messageRepository.save(own)).thenReturn(own);

        messageService.supprimerMessage(9L, clientA, null);

        assertTrue(own.getSupprime());
        verify(journalAuditService).logUserAction(eq(clientA), eq(100L), eq(200L), eq("MESSAGE_SUPPRIME"),
                eq("MESSAGE"), eq(9L), argThat(d -> d.contains("contenu auteur") && d.contains("CLIENT")));

        Message other = message(10L, clientThread, clientA, "contenu modéré", LocalDateTime.now());
        when(messageRepository.findById(10L)).thenReturn(Optional.of(other));
        when(messageRepository.save(other)).thenReturn(other);
        messageService.supprimerMessage(10L, admin, "Signalement client");
        verify(journalAuditService).logUserAction(eq(admin), eq(100L), eq(200L), eq("MESSAGE_SUPPRIME"),
                eq("MESSAGE"), eq(10L), argThat(d -> d.contains("contenu modéré") && d.contains("Signalement client")));
    }

    @Test
    void fil_ferme_refuse_modification_et_message_inexistant_est_404_metier() {
        projet.setStatut("ARCHIVE");
        Message original = message(9L, clientThread, manager, "ancien", LocalDateTime.now());
        when(messageRepository.findById(9L)).thenReturn(Optional.of(original));
        UpdateMessageRequest request = new UpdateMessageRequest();
        request.setContenu("nouveau");
        assertThrows(SecurityException.class, () -> messageService.modifierMessage(9L, request, manager));
        assertThrows(SecurityException.class, () -> messageService.supprimerMessage(9L, manager, null));
        verify(journalAuditService, never()).logUserAction(any(), any(), any(), anyString(), anyString(), any(), anyString());

        when(messageRepository.findById(404L)).thenReturn(Optional.empty());
        assertEquals("Message introuvable.", assertThrows(IllegalArgumentException.class,
                () -> messageService.modifierMessage(404L, request, manager)).getMessage());
    }

    private Utilisateur user(Long id, String role, String profil, Entreprise entreprise) {
        return Utilisateur.builder().id(id).role(role).profil(profil).entreprise(entreprise).build();
    }
    private Message message(Long id, Volet volet, Utilisateur author, String content, LocalDateTime createdAt) {
        return Message.builder().id(id).projet(volet.getProjet()).volet(volet).auteur(author)
                .contenu(content).createdAt(createdAt).supprime(false).build();
    }
    private com.spring.backend.dto.message.CreateMessageRequest createRequest(String content) {
        var request = new com.spring.backend.dto.message.CreateMessageRequest();
        request.setContenu(content);
        return request;
    }
}
