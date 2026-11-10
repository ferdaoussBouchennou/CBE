package com.spring.backend.controller;

import com.spring.backend.dto.UpdateProfileRequest;
import com.spring.backend.dto.UserDto;
import com.spring.backend.service.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthProfileWhitelistTest {
    @Mock private AuthService authService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new AuthController(authService)).build();
    }

    @Test
    void les_champs_proteges_du_profil_sont_ignores() throws Exception {
        when(authService.updateProfile(eq("Bearer token"), any(UpdateProfileRequest.class)))
                .thenAnswer(invocation -> {
                    UpdateProfileRequest request = invocation.getArgument(1);
                    org.junit.jupiter.api.Assertions.assertEquals("Nadia", request.getPrenom());
                    org.junit.jupiter.api.Assertions.assertEquals("Client", request.getNom());
                    org.junit.jupiter.api.Assertions.assertNull(request.getPreferencesNotifications());
                    return UserDto.builder().id(12L).prenom("Nadia").nom("Client")
                            .email("client@entreprise.ma").role("CLIENT").profil("CLIENT").build();
                });

        mockMvc.perform(patch("/api/auth/me")
                        .header("Authorization", "Bearer token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prenom\":\"Nadia\",\"nom\":\"Client\",\"email\":\"intrus@example.com\",\"role\":\"ADMIN\",\"statut\":\"INACTIF\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("client@entreprise.ma"))
                .andExpect(jsonPath("$.role").value("CLIENT"));

        verify(authService).updateProfile(eq("Bearer token"), any(UpdateProfileRequest.class));
    }
}
