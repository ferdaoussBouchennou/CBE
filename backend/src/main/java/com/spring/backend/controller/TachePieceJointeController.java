package com.spring.backend.controller;

import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.TachePieceJointeService;
import com.spring.backend.service.TaskFilesLockedException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriUtils;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@RestController @RequestMapping("/api/taches/{id}/pieces-jointes") @RequiredArgsConstructor @Slf4j
public class TachePieceJointeController {
    private final TachePieceJointeService service;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> upload(@PathVariable Long id, @RequestParam("file") MultipartFile file,
            @RequestParam(value="commentaireId", required=false) Long commentaireId,
            @AuthenticationPrincipal Utilisateur principal, @RequestHeader(value="Authorization", required=false) String auth) {
        try { return ResponseEntity.status(HttpStatus.CREATED).body(service.upload(resolve(principal, auth), id, file, commentaireId)); }
        catch (SecurityException e) { return ResponseEntity.status(403).body(Map.of("error",e.getMessage())); }
        catch (TaskFilesLockedException e) { return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error",e.getMessage())); }
        catch (IllegalArgumentException | IllegalStateException e) { return ResponseEntity.badRequest().body(Map.of("error",e.getMessage())); }
        catch (Exception e) { log.error("Erreur upload pièce jointe tâche {}",id,e); return ResponseEntity.internalServerError().body(Map.of("error","Le fichier n'a pas pu être joint.")); }
    }
    @GetMapping public ResponseEntity<?> list(@PathVariable Long id, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value="Authorization", required=false) String auth) {
        try { return ResponseEntity.ok(service.list(resolve(principal,auth),id)); }
        catch (SecurityException e) { return ResponseEntity.status(403).body(Map.of("error",e.getMessage())); }
        catch (IllegalArgumentException e) { return ResponseEntity.status(404).body(Map.of("error",e.getMessage())); }
    }
    @GetMapping("/{pjId}/telechargement") public ResponseEntity<?> download(@PathVariable Long id,@PathVariable Long pjId,
            @AuthenticationPrincipal Utilisateur principal,@RequestHeader(value="Authorization",required=false) String auth) {
        try { TachePieceJointeService.Download d=service.download(resolve(principal,auth),id,pjId); String name=UriUtils.encode(d.metadata().getNom(), StandardCharsets.UTF_8);
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename*=UTF-8''"+name).body(d.resource()); }
        catch (SecurityException e) { return ResponseEntity.status(403).body(Map.of("error",e.getMessage())); }
        catch (IllegalArgumentException e) { return ResponseEntity.status(404).body(Map.of("error",e.getMessage())); }
        catch (Exception e) { log.error("Erreur téléchargement pièce jointe tâche {}",id,e); return ResponseEntity.internalServerError().body(Map.of("error","Téléchargement impossible.")); }
    }
    @DeleteMapping("/{pjId}") public ResponseEntity<?> delete(@PathVariable Long id,@PathVariable Long pjId,
            @AuthenticationPrincipal Utilisateur principal,@RequestHeader(value="Authorization",required=false) String auth) {
        try { service.delete(resolve(principal,auth),id,pjId); return ResponseEntity.noContent().build(); }
        catch (SecurityException e) { return ResponseEntity.status(403).body(Map.of("error",e.getMessage())); }
        catch (TaskFilesLockedException e) { return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error",e.getMessage())); }
        catch (IllegalStateException e) { return ResponseEntity.badRequest().body(Map.of("error",e.getMessage())); }
        catch (IllegalArgumentException e) { return ResponseEntity.status(404).body(Map.of("error",e.getMessage())); }
        catch (Exception e) { log.error("Erreur suppression pièce jointe tâche {}",id,e); return ResponseEntity.internalServerError().body(Map.of("error","Suppression impossible.")); }
    }
    private Utilisateur resolve(Utilisateur principal,String auth) {
        if(principal!=null)return principal;
        if(auth!=null&&auth.startsWith("Bearer ")&&jwtService.validateToken(auth.substring(7))) {
            String email=jwtService.extractEmail(auth.substring(7)); if(email!=null)return utilisateurRepository.findByEmail(email).orElse(null);
        }
        throw new IllegalArgumentException("Authentification requise.");
    }
}
