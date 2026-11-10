package com.spring.backend.service;

import com.spring.backend.dto.demande.DemandeResponse;
import com.spring.backend.entity.DemandeProjet;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.DemandeProjetRepository;
import com.spring.backend.repository.DemandePieceJointeRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.ReunionParticipantRepository;
import com.spring.backend.repository.ReunionRepository;
import com.spring.backend.repository.TacheRepository;
import com.spring.backend.repository.VoletRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

/**
 * Filtrage des demandes par rôle (espace manager / admin).
 *  - Manager : uniquement les EVOLUTION rattachées à ses propres projets ;
 *    jamais de NOUVEAU_PROJET, ni les évolutions d'un projet non assigné.
 *  - Accès direct (projectId) hors périmètre → SecurityException (403).
 *  - Admin : par défaut les demandes qui le concernent ; avec projectId, tout le projet.
 * Aucune base : repositories mockés.
 */
@ExtendWith(MockitoExtension.class)
class DemandeFiltrageTest {

    @Mock private DemandeProjetRepository demandeProjetRepository;
    @Mock private DemandePieceJointeRepository demandePieceJointeRepository;
    @Mock private ReunionRepository reunionRepository;
    @Mock private ReunionParticipantRepository reunionParticipantRepository;
    @Mock private ProjetRepository projetRepository;
    @Mock private VoletRepository voletRepository;
    @Mock private TacheRepository tacheRepository;
    @Mock private ProjectService projectService;
    @Mock private JournalAuditService journalAuditService;
    @Mock private DocumentService documentService;

    @InjectMocks
    private DemandeService demandeService;

    private Entreprise entreprise;
    private Utilisateur manager;
    private Utilisateur autreManager;
    private Utilisateur admin;

    private Projet projetManager;
    private Projet projetAutre;
    private Projet projetAdmin;

    private DemandeProjet evoMine;
    private DemandeProjet evoAutre;
    private DemandeProjet nouveau;
    private DemandeProjet evoAdmin;

    @BeforeEach
    void setUp() {
        entreprise = Entreprise.builder().id(1L).nom("CBE").build();

        manager = Utilisateur.builder().id(7L).role("ENTREPRISE").profil("MANAGER").entreprise(entreprise).build();
        autreManager = Utilisateur.builder().id(8L).role("ENTREPRISE").profil("MANAGER").entreprise(entreprise).build();
        admin = Utilisateur.builder().id(1L).role("ENTREPRISE").profil("ADMIN").entreprise(entreprise).build();
        Utilisateur client = Utilisateur.builder().id(50L).role("CLIENT").entreprise(entreprise).build();

        projetManager = Projet.builder().id(1L).entreprise(entreprise).manager(manager).build();
        projetAutre = Projet.builder().id(2L).entreprise(entreprise).manager(autreManager).build();
        projetAdmin = Projet.builder().id(3L).entreprise(entreprise).manager(admin).build();

        evoMine = DemandeProjet.builder().id(10L).entreprise(entreprise).client(client)
                .titre("Evo mine").type("EVOLUTION").statut("EN_ATTENTE").projet(projetManager).build();
        evoAutre = DemandeProjet.builder().id(11L).entreprise(entreprise).client(client)
                .titre("Evo autre").type("EVOLUTION").statut("EN_ATTENTE").projet(projetAutre).build();
        nouveau = DemandeProjet.builder().id(12L).entreprise(entreprise).client(client)
                .titre("Nouveau").type("NOUVEAU_PROJET").statut("EN_ATTENTE").build();
        evoAdmin = DemandeProjet.builder().id(13L).entreprise(entreprise).client(client)
                .titre("Evo admin").type("EVOLUTION").statut("EN_ATTENTE").projet(projetAdmin).build();

        lenient().when(reunionRepository.findByDemandeIdOrderByDateDebutDesc(anyLong()))
                .thenReturn(List.of());
    }

    @Test
    void manager_ne_voit_que_les_evolutions_de_ses_projets() {
        when(demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(1L))
                .thenReturn(List.of(evoMine, evoAutre, nouveau));

        List<DemandeResponse> result = demandeService.list(manager, null);

        assertEquals(1, result.size());
        assertEquals(10L, result.get(0).getId());
        assertTrue(result.stream().noneMatch(d -> "NOUVEAU_PROJET".equals(d.getType())),
                "Un manager ne doit jamais recevoir de demande de type NOUVEAU_PROJET.");
    }

    @Test
    void manager_ne_recoit_pas_les_evolutions_d_un_projet_non_assigne() {
        when(demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(1L))
                .thenReturn(List.of(evoAutre));

        List<DemandeResponse> result = demandeService.list(manager, null);

        assertTrue(result.isEmpty(), "Un manager ne doit pas voir les évolutions d'un projet non assigné.");
    }

    @Test
    void manager_acces_direct_hors_perimetre_leve_security_exception() {
        when(projetRepository.findById(2L)).thenReturn(Optional.of(projetAutre));

        assertThrows(SecurityException.class, () -> demandeService.list(manager, 2L));
    }

    @Test
    void manager_avec_filtre_projet_ne_recoit_que_les_evolutions_du_projet() {
        when(projetRepository.findById(1L)).thenReturn(Optional.of(projetManager));
        when(demandeProjetRepository.findByProjetIdAndEntrepriseIdOrderByCreatedAtDesc(1L, 1L))
                .thenReturn(List.of(evoMine, nouveau));

        List<DemandeResponse> result = demandeService.list(manager, 1L);

        assertEquals(List.of(10L), result.stream().map(DemandeResponse::getId).toList());
    }

    @Test
    void manager_ne_peut_pas_traiter_une_evolution_hors_perimetre() {
        when(demandeProjetRepository.findByIdAndEntrepriseId(11L, 1L)).thenReturn(Optional.of(evoAutre));
        var request = new com.spring.backend.dto.demande.UpdateDemandeStatusRequest();
        request.setStatut("ACCEPTEE");

        assertThrows(SecurityException.class, () -> demandeService.updateStatut(manager, 11L, request));
    }

    @Test
    void admin_sans_filtre_ne_voit_que_les_demandes_qui_le_concerne() {
        when(demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(1L))
                .thenReturn(List.of(evoMine, evoAutre, nouveau, evoAdmin));

        List<DemandeResponse> result = demandeService.list(admin, null);

        assertEquals(1, result.size());
        assertEquals(List.of(12L), result.stream().map(DemandeResponse::getId).sorted().toList());
    }

    @Test
    void admin_filtre_explicitement_les_evolutions() {
        when(demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(1L))
                .thenReturn(List.of(evoMine, evoAutre, nouveau, evoAdmin));

        List<DemandeResponse> result = demandeService.list(admin, null, "EVOLUTION");

        assertEquals(List.of(10L, 11L, 13L), result.stream().map(DemandeResponse::getId).sorted().toList());
    }

    @Test
    void admin_avec_projectId_voit_toutes_les_demandes_du_projet() {
        when(demandeProjetRepository.findByProjetIdAndEntrepriseIdOrderByCreatedAtDesc(1L, 1L))
                .thenReturn(List.of(evoMine));

        List<DemandeResponse> result = demandeService.list(admin, 1L);

        assertEquals(1, result.size());
        assertEquals(10L, result.get(0).getId());
    }
}
