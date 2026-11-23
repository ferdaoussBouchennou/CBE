package com.spring.backend.controller;

import com.spring.backend.dto.project.ProjectResponseDto;
import com.spring.backend.dto.project.VoletDto;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import com.spring.backend.service.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.core.MethodParameter;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.Collection;
import java.util.Set;
import org.springframework.data.domain.Pageable;
import org.mockito.ArgumentCaptor;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class GlobalSearchControllerTest {
    @Mock ProjectService projectService;
    @Mock TacheRepository tasks;
    @Mock DemandeProjetRepository demands;
    @Mock DocumentRepository documents;
    @Mock MessageRepository messages;
    @Mock ReunionRepository meetings;
    @Mock UtilisateurRepository users;
    @Mock JwtService jwtService;
    private MockMvc mvc;
    private Projet projectOne;
    private Projet projectTwo;
    private Volet clientVolet;
    private Volet partnerVolet;

    @BeforeEach void setUp() {
        GlobalSearchService search = new GlobalSearchService(projectService, tasks, demands, documents, messages, meetings, users);
        HandlerMethodArgumentResolver principalResolver = new HandlerMethodArgumentResolver() {
            public boolean supportsParameter(MethodParameter parameter) { return parameter.hasParameterAnnotation(AuthenticationPrincipal.class); }
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer container, NativeWebRequest request, org.springframework.web.bind.support.WebDataBinderFactory binderFactory) {
                return request.getAttribute("testUser", NativeWebRequest.SCOPE_REQUEST);
            }
        };
        mvc = MockMvcBuilders.standaloneSetup(new GlobalSearchController(search, users, jwtService)).setCustomArgumentResolvers(principalResolver).build();
        Entreprise company = Entreprise.builder().id(3L).nom("CBE").build();
        projectOne = Projet.builder().id(11L).entreprise(company).nom("Alpha projet").build();
        projectTwo = Projet.builder().id(22L).entreprise(company).nom("Autre projet").build();
        clientVolet = Volet.builder().id(101L).projet(projectOne).type("CLIENT").statut("ACTIF").build();
        partnerVolet = Volet.builder().id(102L).projet(projectOne).type("PARTENAIRE").partenaire(Utilisateur.builder().id(77L).entreprise(company).role("PARTENAIRE").build()).statut("ACTIF").build();
    }

    @AfterEach void clearSecurity() { org.springframework.security.core.context.SecurityContextHolder.clearContext(); }

    @Test void clientSearchOnlyReturnsItsProjects() throws Exception {
        Utilisateur client = user("CLIENT", "CLIENT", 31L);
        when(projectService.getAllProjects(client)).thenReturn(List.of(projectDto(11L,
                VoletDto.builder().id(101L).type("CLIENT").statut("ACTIF").build())));
        when(tasks.searchAccessible(anyCollection(), anyCollection(), eq(true), eq("%al%"), any(Pageable.class))).thenReturn(List.of(task(1L, projectOne, clientVolet, "Alpha tâche")));
        mvc.perform(get("/api/recherche").with(authenticated(client)).param("q", "al"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.resultats.projets.length()").value(1))
                .andExpect(jsonPath("$.resultats.taches.length()").value(1))
                .andExpect(jsonPath("$.resultats.taches[0].projetId").value(11));
        ArgumentCaptor<Collection<Long>> projectIds = ArgumentCaptor.forClass(Collection.class);
        ArgumentCaptor<Collection<Long>> voletIds = ArgumentCaptor.forClass(Collection.class);
        verify(tasks).searchAccessible(projectIds.capture(), voletIds.capture(), eq(true), eq("%al%"), any(Pageable.class));
        org.junit.jupiter.api.Assertions.assertEquals(Set.of(11L), Set.copyOf(projectIds.getValue()));
        org.junit.jupiter.api.Assertions.assertEquals(Set.of(101L), Set.copyOf(voletIds.getValue()));
    }

    @Test void partnerSearchCannotSeeClientVolet() throws Exception {
        Utilisateur partner = user("PARTENAIRE", "PARTENAIRE", 77L);
        when(projectService.getAllProjects(partner)).thenReturn(List.of(projectDto(11L,
                VoletDto.builder().id(102L).type("PARTENAIRE").partenaireId(77L).statut("ACTIF").build())));
        when(tasks.searchAccessible(anyCollection(), anyCollection(), eq(true), eq("%alpha%"), any(Pageable.class))).thenReturn(List.of(task(2L, projectOne, partnerVolet, "Alpha tâche partenaire")));
        mvc.perform(get("/api/recherche").with(authenticated(partner)).param("q", "alpha"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.resultats.taches.length()").value(1))
                .andExpect(jsonPath("$.resultats.taches[0].libelle").value("Alpha tâche partenaire"));
        ArgumentCaptor<Collection<Long>> voletIds = ArgumentCaptor.forClass(Collection.class);
        verify(tasks).searchAccessible(anyCollection(), voletIds.capture(), eq(true), eq("%alpha%"), any(Pageable.class));
        org.junit.jupiter.api.Assertions.assertEquals(Set.of(102L), Set.copyOf(voletIds.getValue()));
    }

    @Test void managerSearchIsLimitedToAssignedProjects() throws Exception {
        Utilisateur manager = user("ENTREPRISE", "MANAGER", 42L);
        when(projectService.getAllProjects(manager)).thenReturn(List.of(projectDto(11L,
                VoletDto.builder().id(101L).type("CLIENT").statut("ACTIF").build())));
        when(tasks.searchAccessible(anyCollection(), anyCollection(), eq(false), eq("%alpha%"), any(Pageable.class))).thenReturn(List.of(task(1L, projectOne, clientVolet, "Alpha tâche")));
        mvc.perform(get("/api/recherche").with(authenticated(manager)).param("q", "alpha"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.resultats.projets.length()").value(1))
                .andExpect(jsonPath("$.resultats.taches.length()").value(1));
        ArgumentCaptor<Collection<Long>> projectIds = ArgumentCaptor.forClass(Collection.class);
        verify(tasks).searchAccessible(projectIds.capture(), anyCollection(), eq(false), eq("%alpha%"), any(Pageable.class));
        org.junit.jupiter.api.Assertions.assertEquals(Set.of(11L), Set.copyOf(projectIds.getValue()));
    }

    @Test void queryShorterThanTwoCharactersReturnsBadRequest() throws Exception {
        mvc.perform(get("/api/recherche").with(authenticated(user("CLIENT", "CLIENT", 31L))).param("q", "a"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").exists());
    }

    private RequestPostProcessor authenticated(Utilisateur user) {
        return request -> { request.setAttribute("testUser", user); return request; };
    }
    private Utilisateur user(String role, String profile, Long id) {
        return Utilisateur.builder().id(id).email("user" + id + "@cbe.ma").role(role).profil(profile).entreprise(Entreprise.builder().id(3L).nom("CBE").build()).build();
    }
    private ProjectResponseDto projectDto(Long id, VoletDto volet) {
        return ProjectResponseDto.builder().id(id).nom("Alpha projet").code("PRJ-A").volets(List.of(volet)).build();
    }
    private Tache task(Long id, Projet project, Volet volet, String title) {
        return Tache.builder().id(id).projet(project).volet(volet).titre(title).description("Alpha description").statut("A_FAIRE").build();
    }
}
