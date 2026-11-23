package com.spring.backend.controller;

import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.GlobalSearchService;
import com.spring.backend.service.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/recherche")
@RequiredArgsConstructor
public class GlobalSearchController {
    private final GlobalSearchService service;
    private final UtilisateurRepository users;
    private final JwtService jwtService;

    @GetMapping
    public ResponseEntity<?> search(@RequestParam(required = false) String q,
                                    @RequestParam(required = false) Integer limite,
                                    @AuthenticationPrincipal Utilisateur principal,
                                    @RequestHeader(value = "Authorization", required = false) String authorization) {
        try {
            Utilisateur user = principal;
            if (user == null && authorization != null && authorization.startsWith("Bearer ")) {
                String token = authorization.substring(7).trim();
                if (jwtService.validateToken(token)) user = users.findByEmail(jwtService.extractEmail(token)).orElse(null);
            }
            if (user == null) throw new SecurityException("Authentification requise.");
            return ResponseEntity.ok(service.search(user, q, limite));
        } catch (SecurityException e) { return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage())); }
        catch (IllegalArgumentException e) { return ResponseEntity.badRequest().body(Map.of("error", e.getMessage())); }
    }
}
