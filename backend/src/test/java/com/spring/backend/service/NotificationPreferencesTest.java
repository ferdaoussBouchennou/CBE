package com.spring.backend.service;

import com.spring.backend.entity.DemandeProjet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.DemandeProjetRepository;
import com.spring.backend.repository.LuMarquageRepository;
import com.spring.backend.repository.ReunionParticipantRepository;
import com.spring.backend.repository.ReunionRepository;
import com.spring.backend.repository.TacheRepository;
import com.spring.backend.repository.WorkflowEtapeRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationPreferencesTest {
    @Mock private DemandeProjetRepository demandes;
    @Mock private ReunionRepository reunions;
    @Mock private ReunionParticipantRepository participants;
    @Mock private WorkflowEtapeRepository workflowEtapes;
    @Mock private LuMarquageRepository lus;
    @Mock private TacheRepository taches;

    @Test
    void les_preferences_du_client_filtrent_les_notifications_par_type() {
        NotificationService service = new NotificationService(demandes, reunions, participants, workflowEtapes, lus, taches);
        Utilisateur client = Utilisateur.builder().id(7L).role("CLIENT").notificationDemande(false).build();
        DemandeProjet demande = DemandeProjet.builder().id(12L).titre("Demande de projet").statut("EN_ATTENTE").build();
        when(demandes.findByClientIdOrderByCreatedAtDesc(7L)).thenReturn(List.of(demande));
        when(reunions.findByClientIdOrParticipant(7L)).thenReturn(List.of());
        when(workflowEtapes.findPendingClientSteps(7L)).thenReturn(List.of());
        when(taches.findByResponsableIdOrderByCreatedAtDesc(7L)).thenReturn(List.of());
        when(lus.findByUtilisateurId(7L)).thenReturn(List.of());

        assertEquals(0, service.listForUser(client).size());
        client.setNotificationDemande(true);
        assertEquals(1, service.listForUser(client).size());
    }
}
