package com.spring.backend.controller;

import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.TachePieceJointeService;
import com.spring.backend.service.TaskFilesLockedException;
import com.spring.backend.dto.project.TachePieceJointeResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.core.io.ByteArrayResource;
import java.util.Optional;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class TachePieceJointeControllerTest {
    @Mock TachePieceJointeService service; @Mock UtilisateurRepository users; @Mock JwtService jwt;
    MockMvc mvc;
    @BeforeEach void setup(){
        Utilisateur admin=Utilisateur.builder().id(2L).email("admin@x.ma").role("ENTREPRISE").profil("ADMIN").build();
        when(jwt.validateToken("token")).thenReturn(true);when(jwt.extractEmail("token")).thenReturn("admin@x.ma");when(users.findByEmail("admin@x.ma")).thenReturn(Optional.of(admin));
        mvc=MockMvcBuilders.standaloneSetup(new TachePieceJointeController(service,users,jwt)).setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver()).build();
    }
    @Test void uploadEntrepriseOk() throws Exception {when(service.upload(any(),eq(9L),any(),isNull())).thenReturn(null);mvc.perform(multipart("/api/taches/9/pieces-jointes").file(new MockMultipartFile("file","preuve.pdf","application/pdf",new byte[]{1})).header("Authorization","Bearer token")).andExpect(status().isCreated());}
    @Test void uploadClientOk() throws Exception {when(service.upload(any(),eq(9L),any(),eq(15L))).thenReturn(null);mvc.perform(multipart("/api/taches/9/pieces-jointes").file(new MockMultipartFile("file","preuve.pdf","application/pdf",new byte[]{1})).param("commentaireId","15").header("Authorization","Bearer token")).andExpect(status().isCreated());}
    @Test void clientEtranger403() throws Exception {when(service.upload(any(),eq(9L),any(),isNull())).thenThrow(new SecurityException("Tâche non attribuée"));mvc.perform(multipart("/api/taches/9/pieces-jointes").file(new MockMultipartFile("file","preuve.pdf","application/pdf",new byte[]{1})).header("Authorization","Bearer token")).andExpect(status().isForbidden());}
    @Test void fichierTropGros400() throws Exception {when(service.upload(any(),eq(9L),any(),isNull())).thenThrow(new IllegalArgumentException("Le fichier dépasse 10 Mo."));mvc.perform(multipart("/api/taches/9/pieces-jointes").file(new MockMultipartFile("file","preuve.pdf","application/pdf",new byte[]{1})).header("Authorization","Bearer token")).andExpect(status().isBadRequest());}
    @Test void depotTacheTerminee409() throws Exception {when(service.upload(any(),eq(9L),any(),isNull())).thenThrow(new TaskFilesLockedException("Tâche terminée : rouvrez-la pour modifier ses fichiers"));mvc.perform(multipart("/api/taches/9/pieces-jointes").file(new MockMultipartFile("file","preuve.pdf","application/pdf",new byte[]{1})).header("Authorization","Bearer token")).andExpect(status().isConflict());}
    @Test void suppressionTacheTerminee409() throws Exception {org.mockito.Mockito.doThrow(new TaskFilesLockedException("Tâche terminée : rouvrez-la pour modifier ses fichiers")).when(service).delete(any(),eq(9L),eq(12L));mvc.perform(delete("/api/taches/9/pieces-jointes/12").header("Authorization","Bearer token")).andExpect(status().isConflict());}
    @Test void depotApresReouverture201() throws Exception {when(service.upload(any(),eq(9L),any(),isNull())).thenReturn(TachePieceJointeResponse.builder().id(12L).nom("preuve.pdf").build());mvc.perform(multipart("/api/taches/9/pieces-jointes").file(new MockMultipartFile("file","preuve.pdf","application/pdf",new byte[]{1})).header("Authorization","Bearer token")).andExpect(status().isCreated());}
    @Test void telechargementResteAutorise200() throws Exception {TachePieceJointeResponse metadata=TachePieceJointeResponse.builder().id(12L).nom("preuve.pdf").build();when(service.download(any(),eq(9L),eq(12L))).thenReturn(new TachePieceJointeService.Download(metadata,new ByteArrayResource(new byte[]{1})));mvc.perform(get("/api/taches/9/pieces-jointes/12/telechargement").header("Authorization","Bearer token")).andExpect(status().isOk());}
}
