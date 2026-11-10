package com.spring.backend.controller;

import com.spring.backend.dto.document.DocumentResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.DocumentService;
import com.spring.backend.service.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/documents")
@RequiredArgsConstructor
public class DocumentController {

    private final DocumentService documentService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> upload(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam("file") MultipartFile file,
            @RequestParam("projetId") Long projetId,
            @RequestParam(value = "voletId", required = false) Long voletId,
            @RequestParam(value = "tacheId", required = false) Long tacheId,
            @RequestParam(value = "sujetId", required = false) Long sujetId) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            DocumentResponse response = documentService.upload(user, projetId, voletId, tacheId, sujetId, file);
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur upload: " + e.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<?> listMine(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value="q",required=false) String q,@RequestParam(value="projetId",required=false) Long projetId,
            @RequestParam(value="du",required=false) java.time.LocalDate du,@RequestParam(value="au",required=false) java.time.LocalDate au,
            @RequestParam(value="origine",required=false) String origine,@RequestParam(value="tacheId",required=false) Long tacheId,
            @RequestParam(value="sujetId",required=false) Long sujetId,@RequestParam(value="deposePar",required=false) String deposePar,
            @RequestParam(value="clientId",required=false) Long clientId,
            @RequestParam(value="type",required=false) String type,@RequestParam(value="tailleMin",required=false) Long tailleMin,
            @RequestParam(value="tailleMax",required=false) Long tailleMax,@RequestParam(value="tri",required=false) String tri,
            @RequestParam(value="page",required=false) Integer page,@RequestParam(value="taille",required=false) Integer taille) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            boolean filtering=q!=null||projetId!=null||du!=null||au!=null||origine!=null||tacheId!=null||sujetId!=null||deposePar!=null||clientId!=null||type!=null||tailleMin!=null||tailleMax!=null||tri!=null||page!=null||taille!=null;
            if(filtering)return ResponseEntity.ok(documentService.search(user,q,projetId,du,au,origine,tacheId,sujetId,clientId,deposePar,type,tailleMin,tailleMax,tri,page==null?0:page,taille==null?20:taille));
            return ResponseEntity.ok(documentService.listMine(user));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @GetMapping("/projet/{projetId}")
    public ResponseEntity<?> getByProjet(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long projetId,
            @RequestParam(value = "voletId", required = false) Long voletId) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<DocumentResponse> list;
            if (voletId != null) {
                list = documentService.getByProjetAndVolet(user, projetId, voletId);
            } else {
                list = documentService.getByProjet(user, projetId);
            }
            return ResponseEntity.ok(list);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (com.spring.backend.service.TaskFilesLockedException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<?> download(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            Resource resource = documentService.download(user, id);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + resource.getFilename() + "\"")
                    .body(resource);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            documentService.softDelete(user, id);
            return ResponseEntity.ok(Map.of("message", "Document supprimé."));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (com.spring.backend.service.TaskFilesLockedException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    private Utilisateur resolveUser(Utilisateur principal, String authHeader) {
        if (principal != null) return principal;
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            if (jwtService.validateToken(token)) {
                String email = jwtService.extractEmail(token);
                if (email != null) return utilisateurRepository.findByEmail(email).orElse(null);
            }
        }
        throw new IllegalArgumentException("Authentification requise.");
    }
}
