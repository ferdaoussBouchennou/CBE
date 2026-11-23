package com.spring.backend.controller;

import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import com.spring.backend.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.core.MethodParameter;
import org.springframework.web.context.request.NativeWebRequest;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.junit.jupiter.api.extension.ExtendWith;

@ExtendWith(MockitoExtension.class)
class HistoriqueControllerTest {
    @Mock JournalAuditRepository auditRepository;
    @Mock ProjetRepository projectRepository;
    @Mock UtilisateurRepository users;
    @Mock JwtService jwtService;
    private MockMvc mvc;
    private Utilisateur admin;
    private Utilisateur manager;

    @BeforeEach void setUp() {
        JournalAuditService service = new JournalAuditService(auditRepository, projectRepository, users);
        HandlerMethodArgumentResolver principalResolver = new HandlerMethodArgumentResolver() {
            public boolean supportsParameter(MethodParameter parameter) { return parameter.hasParameterAnnotation(AuthenticationPrincipal.class); }
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer container, NativeWebRequest request, org.springframework.web.bind.support.WebDataBinderFactory binderFactory) {
                return request.getAttribute("testUser", NativeWebRequest.SCOPE_REQUEST);
            }
        };
        mvc = MockMvcBuilders.standaloneSetup(new HistoriqueController(service, users, jwtService)).setCustomArgumentResolvers(principalResolver).build();
        Entreprise company = Entreprise.builder().id(3L).nom("CBE").build();
        admin = Utilisateur.builder().id(1L).email("admin@cbe.ma").prenom("Ada").nom("Admin").role("ENTREPRISE").profil("ADMIN").entreprise(company).build();
        manager = Utilisateur.builder().id(2L).email("manager@cbe.ma").prenom("Mo").nom("Manager").role("ENTREPRISE").profil("MANAGER").entreprise(company).build();
    }

    @Test void managerCannotReadCompanyAudit() throws Exception {
        mvc.perform(get("/api/historique").requestAttr("testUser", manager).param("page", "0"))
                .andExpect(status().isForbidden());
    }

    @Test void combinedFiltersReturnReadableDescriptionAndKeepRawDetailSeparate() throws Exception {
        JournalAudit audit = JournalAudit.builder().id(5L).entrepriseId(3L).utilisateurId(1L).projetId(11L)
                .action("PROJET_CLOTURE").entiteType("PROJET").details("{\"status\":\"ARCHIVE\"}")
                .createdAt(LocalDateTime.of(2026, 11, 22, 10, 30)).build();
        Projet project = Projet.builder().id(11L).entreprise(admin.getEntreprise()).nom("Projet Alpha").build();
        when(auditRepository.findByEntrepriseIdOrderByCreatedAtDesc(3L)).thenReturn(List.of(audit));
        when(users.findById(1L)).thenReturn(Optional.of(admin));
        when(projectRepository.findById(11L)).thenReturn(Optional.of(project));
        mvc.perform(get("/api/historique").requestAttr("testUser", admin).param("q", "clôturé")
                        .param("utilisateurId", "1").param("role", "Administrateur").param("categorie", "PROJET")
                        .param("projetId", "11").param("du", "2026-11-22").param("au", "2026-11-23").param("page", "0").param("taille", "10"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].description").value("Ada Admin a clôturé le projet pour le projet « Projet Alpha »."))
                .andExpect(jsonPath("$.items[0].detail").value("{\"status\":\"ARCHIVE\"}"));
    }
}
