package com.spring.backend.controller;

import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.service.DemandeService;
import com.spring.backend.service.DuplicatePartnerAssociationException;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.ProjectService;
import com.spring.backend.repository.UtilisateurRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.context.request.NativeWebRequest;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class PartnerAssignmentControllerTest {
    @Mock ProjectService projects;
    @Mock DemandeService demandes;
    @Mock UtilisateurRepository users;
    @Mock JwtService jwt;
    MockMvc mvc;
    Utilisateur admin;

    @BeforeEach void setUp() {
        HandlerMethodArgumentResolver principalResolver = new HandlerMethodArgumentResolver() {
            public boolean supportsParameter(MethodParameter p) { return p.hasParameterAnnotation(AuthenticationPrincipal.class); }
            public Object resolveArgument(MethodParameter p, ModelAndViewContainer c, NativeWebRequest r,
                    org.springframework.web.bind.support.WebDataBinderFactory b) { return r.getAttribute("testUser", NativeWebRequest.SCOPE_REQUEST); }
        };
        mvc = MockMvcBuilders.standaloneSetup(new ProjectController(projects, demandes, users, jwt))
                .setCustomArgumentResolvers(principalResolver).build();
        admin = Utilisateur.builder().id(7L).role("ENTREPRISE").profil("ADMIN")
                .entreprise(Entreprise.builder().id(3L).build()).build();
    }

    @Test void alreadyAssociatedPartnerReturns409() throws Exception {
        when(projects.replacePartner(eq(41L), eq(8L), any(), same(admin)))
                .thenThrow(new DuplicatePartnerAssociationException("Partenaire déjà associé."));
        mvc.perform(post("/api/projects/41/volets/8/remplacer-partenaire").requestAttr("testUser", admin)
                .contentType("application/json").content("{\"nouveauPartenaireId\":12,\"motif\":\"Motif suffisamment long pour ce changement\"}"))
                .andExpect(status().isConflict());
    }

    @Test void shortReasonReturns400() throws Exception {
        mvc.perform(post("/api/projects/41/volets/8/remplacer-partenaire").requestAttr("testUser", admin)
                .contentType("application/json").content("{\"nouveauPartenaireId\":12,\"motif\":\"Trop court\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(projects);
    }

    @Test void directRemovalOnStartedProjectReturns409() throws Exception {
        when(projects.updateProjectAssignments(eq(41L), any(), same(admin)))
                .thenThrow(new IllegalStateException("Le projet a démarré."));
        mvc.perform(put("/api/projects/41/assignments").requestAttr("testUser", admin)
                .contentType("application/json").content("{\"managerIds\":[9],\"partnerIds\":[]}"))
                .andExpect(status().isConflict());
    }

    @Test void directRemovalOnNotStartedProjectReturns200() throws Exception {
        when(projects.updateProjectAssignments(eq(41L), any(), same(admin))).thenReturn(null);
        mvc.perform(put("/api/projects/41/assignments").requestAttr("testUser", admin)
                .contentType("application/json").content("{\"managerIds\":[9],\"partnerIds\":[]}"))
                .andExpect(status().isOk());
    }
}
