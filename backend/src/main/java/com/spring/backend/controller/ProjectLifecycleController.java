package com.spring.backend.controller;

import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.ProjectLifecycleService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.util.Map;

@RestController @RequestMapping("/api/projects/{projectId}") @RequiredArgsConstructor
public class ProjectLifecycleController {
    private final ProjectLifecycleService service;
    private final UtilisateurRepository users;
    private final JwtService jwtService;

    @GetMapping("/deliverables") public ResponseEntity<?> list(@PathVariable Long projectId, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value="Authorization", required=false) String auth) {
        return call(() -> service.listDeliverables(projectId, resolve(principal, auth)));
    }
    @PostMapping(value="/deliverables", consumes=MediaType.MULTIPART_FORM_DATA_VALUE) public ResponseEntity<?> create(@PathVariable Long projectId,
            @RequestParam(required=false) Long voletId, @RequestParam(required=false) String titre, @RequestParam(required=false) String description,
            @RequestParam(required=false) String commentaire, @RequestParam(required=false) MultipartFile file,
            @AuthenticationPrincipal Utilisateur principal, @RequestHeader(value="Authorization", required=false) String auth) {
        return call(() -> ResponseEntity.status(HttpStatus.CREATED).body(service.createDeliverable(projectId, voletId, titre, description, commentaire, file, resolve(principal, auth))));
    }
    @PostMapping(value="/deliverables/{deliverableId}/versions", consumes=MediaType.MULTIPART_FORM_DATA_VALUE) public ResponseEntity<?> resubmit(@PathVariable Long projectId, @PathVariable Long deliverableId,
            @RequestParam(required=false) String commentaire, @RequestParam(required=false) MultipartFile file,
            @AuthenticationPrincipal Utilisateur principal, @RequestHeader(value="Authorization", required=false) String auth) {
        return call(() -> service.resubmit(deliverableId, commentaire, file, resolve(principal, auth)));
    }
    @PostMapping("/deliverables/{deliverableId}/decision") public ResponseEntity<?> decision(@PathVariable Long projectId, @PathVariable Long deliverableId,
            @RequestBody Map<String,String> body, @AuthenticationPrincipal Utilisateur principal, @RequestHeader(value="Authorization", required=false) String auth) {
        return call(() -> service.review(deliverableId, body.get("decision"), body.get("commentaire"), resolve(principal, auth)));
    }
    @GetMapping("/closure/readiness") public ResponseEntity<?> readiness(@PathVariable Long projectId, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value="Authorization", required=false) String auth) { return call(() -> service.closureReadiness(projectId, resolve(principal, auth))); }
    @PostMapping("/closure") public ResponseEntity<?> close(@PathVariable Long projectId, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value="Authorization", required=false) String auth) { return call(() -> service.closeProject(projectId, resolve(principal, auth))); }
    @GetMapping("/closure") public ResponseEntity<?> dossier(@PathVariable Long projectId, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value="Authorization", required=false) String auth) { return call(() -> service.closureDossier(projectId, resolve(principal, auth))); }
    @GetMapping("/closure/pdf") public ResponseEntity<?> dossierPdf(@PathVariable Long projectId, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value="Authorization", required=false) String auth) {
        return call(() -> ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"dossier-cloture-projet-" + projectId + ".pdf\"")
                .body(service.closurePdf(projectId, resolve(principal, auth))));
    }

    private ResponseEntity<?> call(Work work) {
        try { Object result = work.run(); return result instanceof ResponseEntity<?> response ? response : ResponseEntity.ok(result); }
        catch (SecurityException e) { return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage())); }
        catch (IllegalArgumentException e) { return ResponseEntity.badRequest().body(Map.of("error", e.getMessage())); }
        catch (IllegalStateException e) { return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage())); }
        catch (Exception e) { return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", "Une erreur est survenue.")); }
    }
    private Utilisateur resolve(Utilisateur principal, String auth) {
        if (principal != null) return principal;
        Object p = SecurityContextHolder.getContext().getAuthentication() == null ? null : SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (p instanceof Utilisateur user) return user;
        if (auth != null && auth.startsWith("Bearer ") && jwtService.validateToken(auth.substring(7).trim())) {
            String email = jwtService.extractEmail(auth.substring(7).trim());
            return users.findByEmail(email).orElseThrow(() -> new SecurityException("Utilisateur non trouvé."));
        }
        throw new SecurityException("Authentification requise.");
    }
    @FunctionalInterface private interface Work { Object run() throws Exception; }
}
