package com.spring.backend.service;

import com.spring.backend.dto.document.DocumentResponse;
import com.spring.backend.entity.Document;
import com.spring.backend.entity.EchangeEvenement;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.entity.WorkflowEtape;
import com.spring.backend.repository.DocumentRepository;
import com.spring.backend.repository.EchangeEvenementRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.VoletRepository;
import com.spring.backend.repository.WorkflowEtapeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class DocumentService {

    private final DocumentRepository documentRepository;
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final EchangeEvenementRepository echangeEvenementRepository;
    private final JournalAuditService auditService;

    @Value("${app.upload.dir:uploads/documents}")
    private String uploadDir;

    @Transactional
    public DocumentResponse upload(Utilisateur currentUser, Long projetId, Long voletId, Long tacheId,
                                   Long sujetId, MultipartFile file) throws IOException {
        Projet projet = requireProjectAccess(currentUser, projetId);

        if ("CLIENT".equalsIgnoreCase(currentUser.getRole()) && isProjetCloture(projet)) {
            throw new SecurityException("Le projet est clôturé, dépôt impossible.");
        }

        // Create upload directory
        Path uploadPath = Paths.get(uploadDir, String.valueOf(projetId));
        Files.createDirectories(uploadPath);

        // Generate unique filename
        String originalName = file.getOriginalFilename();
        String storedName = UUID.randomUUID() + "_" + originalName;
        Path filePath = uploadPath.resolve(storedName);
        Files.copy(file.getInputStream(), filePath, StandardCopyOption.REPLACE_EXISTING);

        Document doc = Document.builder()
                .projet(projet)
                .nom(originalName)
                .cheminStockage(filePath.toString())
                .typeMime(file.getContentType())
                .taille(file.getSize())
                .deposePar(currentUser)
                .build();

        if (voletId != null) {
            Volet volet = voletRepository.findById(voletId).orElse(null);
            doc.setVolet(volet);
        }
        if (sujetId != null) {
            doc.setSujetId(sujetId);
        }

        doc = documentRepository.save(doc);

        if (sujetId != null) {
            WorkflowEtape sujet = workflowEtapeRepository.findById(sujetId).orElse(null);
            if (sujet != null && !"VALIDEE".equalsIgnoreCase(sujet.getStatut())) {
                Volet volet = sujet.getVolet();
                echangeEvenementRepository.save(EchangeEvenement.builder()
                        .sujet(sujet)
                        .volet(volet)
                        .projet(projet)
                        .auteur(currentUser)
                        .type("DOCUMENT_DEPOSE")
                        .contenu("Dépôt du document « " + originalName + " »")
                        .statutApres(sujet.getStatut())
                        .documentId(doc.getId())
                        .build());
            }
        }

        auditService.logAction(currentUser.getEntreprise().getId(), currentUser.getId(),
                projetId, voletId, "UPLOAD", "DOCUMENT", doc.getId(),
                "Document déposé: " + originalName, null);

        return toResponse(doc);
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listMine(Utilisateur currentUser) {
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            return documentRepository.findVisibleForClient(currentUser.getId())
                    .stream().map(this::toResponse).collect(Collectors.toList());
        }
        throw new IllegalArgumentException("Cette liste est réservée à l'espace client.");
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> getByProjet(Utilisateur currentUser, Long projetId) {
        requireProjectAccess(currentUser, projetId);

        return documentRepository.findByProjetIdAndSupprimeOrderByCreatedAtDesc(projetId, false)
                .stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> getByProjetAndVolet(Utilisateur currentUser, Long projetId, Long voletId) {
        requireProjectAccess(currentUser, projetId);

        return documentRepository.findByProjetIdAndVoletIdAndSupprime(projetId, voletId, false)
                .stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Resource download(Utilisateur currentUser, Long documentId) throws MalformedURLException {
        Document doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new IllegalArgumentException("Document introuvable."));
        requireDocumentAccess(currentUser, doc);

        Path filePath = Paths.get(doc.getCheminStockage());
        Resource resource = new UrlResource(filePath.toUri());
        if (!resource.exists()) {
            throw new IllegalArgumentException("Fichier introuvable sur le serveur.");
        }
        return resource;
    }

    @Transactional
    public void softDelete(Utilisateur currentUser, Long documentId) {
        Document doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new IllegalArgumentException("Document introuvable."));
        requireDocumentAccess(currentUser, doc);

        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            if (doc.getDeposePar() == null || !doc.getDeposePar().getId().equals(currentUser.getId())) {
                throw new SecurityException("Vous ne pouvez supprimer que vos propres documents.");
            }
            if (isProjetCloture(doc.getProjet())) {
                throw new SecurityException("Le projet est clôturé, suppression impossible.");
            }
        }

        doc.setSupprime(true);
        documentRepository.save(doc);

        auditService.logAction(currentUser.getEntreprise().getId(), currentUser.getId(),
                doc.getProjet().getId(), null, "SUPPRESSION", "DOCUMENT", doc.getId(),
                "Document supprimé: " + doc.getNom(), null);
    }

    private Projet requireProjectAccess(Utilisateur currentUser, Long projetId) {
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            return projetRepository.findById(projetId)
                    .filter(p -> p.getClient() != null && p.getClient().getId().equals(currentUser.getId()))
                    .orElseThrow(() -> new SecurityException("Accès non autorisé à ce projet."));
        }
        return projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
    }

    private void requireDocumentAccess(Utilisateur currentUser, Document doc) {
        Projet projet = doc.getProjet();
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            boolean owner = projet.getClient() != null && projet.getClient().getId().equals(currentUser.getId());
            boolean clientVolet = doc.getVolet() == null || "CLIENT".equalsIgnoreCase(doc.getVolet().getType());
            if (!owner || !clientVolet) {
                throw new SecurityException("Accès non autorisé.");
            }
            return;
        }
        if (!projet.getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
            throw new IllegalStateException("Accès non autorisé.");
        }
    }

    private boolean isProjetCloture(Projet projet) {
        if (projet == null || projet.getStatut() == null) return false;
        String statut = projet.getStatut();
        return "CLOTURE".equalsIgnoreCase(statut) || "TERMINE".equalsIgnoreCase(statut);
    }

    private DocumentResponse toResponse(Document d) {
        return DocumentResponse.builder()
                .id(d.getId())
                .projetId(d.getProjet().getId())
                .projetNom(d.getProjet().getNom())
                .voletId(d.getVolet() != null ? d.getVolet().getId() : null)
                .tacheId(d.getTache() != null ? d.getTache().getId() : null)
                .nom(d.getNom())
                .typeMime(d.getTypeMime())
                .taille(d.getTaille())
                .deposePar(d.getDeposePar().getId())
                .deposeParNom(d.getDeposePar().getPrenom() + " " + d.getDeposePar().getNom())
                .createdAt(d.getCreatedAt())
                .build();
    }
}
