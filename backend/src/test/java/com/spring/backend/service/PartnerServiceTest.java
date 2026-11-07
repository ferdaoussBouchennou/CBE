package com.spring.backend.service;

import com.spring.backend.dto.partner.CreatePartnerRequest;
import com.spring.backend.dto.partner.PartnerResponse;
import com.spring.backend.dto.partner.UpdatePartnerRequest;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.repository.VoletRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.mockito.Mockito.lenient;

@ExtendWith(MockitoExtension.class)
class PartnerServiceTest {

    @Mock
    private UtilisateurRepository utilisateurRepository;

    @Mock
    private AccountInvitationService accountInvitationService;

    @Mock
    private ProjetRepository projetRepository;

    @Mock
    private VoletRepository voletRepository;

    @Mock
    private JournalAuditService journalAuditService;

    @InjectMocks
    private PartnerService partnerService;

    private Entreprise entreprise;
    private Utilisateur admin;
    private Utilisateur partner;

    @BeforeEach
    void setUp() {
        entreprise = Entreprise.builder()
                .id(1L)
                .nom("Acme Corp")
                .pays("MA")
                .taille("1-10")
                .build();

        admin = Utilisateur.builder()
                .id(10L)
                .nom("El Idrissi")
                .prenom("Fatima")
                .email("admin@acme.com")
                .role("ENTREPRISE")
                .profil("ADMIN")
                .entreprise(entreprise)
                .actif(true)
                .build();

        partner = Utilisateur.builder()
                .id(20L)
                .nom("Benzekri")
                .prenom("Karim")
                .email("karim@partner.com")
                .telephone("0612345678")
                .raisonSociale("Design Studio SARL")
                .role("PARTENAIRE")
                .profil(null)
                .entreprise(entreprise)
                .actif(true)
                .mustChangePassword(true)
                .createdBy(10L)
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        lenient().when(projetRepository.countByPartenaireId(any())).thenReturn(0L);
    }

    @Test
    void testCreatePartner_Success() {
        CreatePartnerRequest request = CreatePartnerRequest.builder()
                .email("karim@partner.com")
                .nom("Benzekri")
                .prenom("Karim")
                .telephone("0612345678")
                .raisonSociale("Design Studio SARL")
                .build();

        when(utilisateurRepository.existsByEmail("karim@partner.com")).thenReturn(false);
        when(utilisateurRepository.save(any(Utilisateur.class))).thenAnswer(call -> {
            Utilisateur created = call.getArgument(0);
            created.setId(partner.getId());
            return created;
        });
        when(accountInvitationService.sendInvitation(eq(admin), any(Utilisateur.class), eq("Partenaire"))).thenReturn(true);

        PartnerResponse response = partnerService.createPartner(admin, request);

        assertNotNull(response);
        assertEquals("karim@partner.com", response.getEmail());
        assertEquals("Design Studio SARL", response.getRaisonSociale());
        assertEquals("PARTENAIRE", response.getRole());
        assertTrue(response.getMustChangePassword());
        assertFalse(response.getActif());
        assertTrue(response.getInvitationEnvoyee());
        verify(accountInvitationService).sendInvitation(eq(admin), any(Utilisateur.class), eq("Partenaire"));
    }

    @Test
    void testCreatePartner_EmailAlreadyExists() {
        CreatePartnerRequest request = CreatePartnerRequest.builder()
                .email("karim@partner.com")
                .nom("Benzekri")
                .prenom("Karim")
                .raisonSociale("Design Studio SARL")
                .build();

        when(utilisateurRepository.existsByEmail("karim@partner.com")).thenReturn(true);

        assertThrows(IllegalArgumentException.class, () -> partnerService.createPartner(admin, request));
        verify(utilisateurRepository, never()).save(any());
    }

    @Test
    void testCreatePartner_NonAdminForbidden() {
        Utilisateur nonAdmin = Utilisateur.builder()
                .id(11L)
                .role("CLIENT")
                .profil(null)
                .entreprise(entreprise)
                .build();

        CreatePartnerRequest request = CreatePartnerRequest.builder()
                .email("karim@partner.com")
                .nom("Benzekri")
                .prenom("Karim")
                .raisonSociale("Design Studio SARL")
                .build();

        assertThrows(SecurityException.class, () -> partnerService.createPartner(nonAdmin, request));
    }

    @Test
    void testGetAllPartners_WithFilter() {
        when(utilisateurRepository.findByEntrepriseIdAndRoleOrderByCreatedAtDesc(1L, "PARTENAIRE"))
                .thenReturn(List.of(partner));

        List<PartnerResponse> all = partnerService.getAllPartners(admin, null, null);
        assertEquals(1, all.size());

        List<PartnerResponse> filtered = partnerService.getAllPartners(admin, "Design", true);
        assertEquals(1, filtered.size());

        List<PartnerResponse> none = partnerService.getAllPartners(admin, "Inconnu", true);
        assertEquals(0, none.size());
    }

    @Test
    void testGetPartnerById_Success() {
        when(utilisateurRepository.findByIdAndEntrepriseIdAndRole(20L, 1L, "PARTENAIRE"))
                .thenReturn(Optional.of(partner));

        PartnerResponse res = partnerService.getPartnerById(admin, 20L);
        assertNotNull(res);
        assertEquals(20L, res.getId());
    }

    @Test
    void testUpdatePartner_Success() {
        UpdatePartnerRequest req = UpdatePartnerRequest.builder()
                .nom("Benzekri Modif")
                .prenom("Karim")
                .email("karim.new@partner.com")
                .raisonSociale("Design Agency")
                .telephone("0699999999")
                .build();

        when(utilisateurRepository.findByIdAndEntrepriseIdAndRole(20L, 1L, "PARTENAIRE"))
                .thenReturn(Optional.of(partner));
        when(utilisateurRepository.findByEmail("karim.new@partner.com")).thenReturn(Optional.empty());
        when(utilisateurRepository.save(any(Utilisateur.class))).thenAnswer(i -> i.getArgument(0));

        PartnerResponse res = partnerService.updatePartner(admin, 20L, req);
        assertEquals("Benzekri Modif", res.getNom());
        assertEquals("karim.new@partner.com", res.getEmail());
        assertEquals("Design Agency", res.getRaisonSociale());
    }

    @Test
    void testResetPassword_Success() {
        when(utilisateurRepository.findByIdAndEntrepriseIdAndRole(20L, 1L, "PARTENAIRE"))
                .thenReturn(Optional.of(partner));
        when(accountInvitationService.sendPasswordReset(admin, partner, "Partenaire")).thenReturn(true);

        PartnerResponse res = partnerService.resetPassword(admin, 20L);

        assertTrue(res.getMustChangePassword());
        assertTrue(res.getInvitationEnvoyee());
        verify(accountInvitationService).sendPasswordReset(admin, partner, "Partenaire");
    }
}
