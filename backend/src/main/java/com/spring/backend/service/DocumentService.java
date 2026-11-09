package com.spring.backend.service;

import com.spring.backend.dto.document.DocumentResponse;
import com.spring.backend.entity.Document;
import com.spring.backend.entity.EchangeEvenement;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Tache;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.entity.WorkflowEtape;
import com.spring.backend.repository.DocumentRepository;
import com.spring.backend.repository.EchangeEvenementRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.TacheRepository;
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
    private final TacheRepository tacheRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final EchangeEvenementRepository echangeEvenementRepository;
    private final JournalAuditService auditService;
    private final ProjectService projectService;

    @Value("${app.upload.dir:uploads/documents}")
    private String uploadDir;

    @Transactional
    public DocumentResponse upload(Utilisateur currentUser, Long projetId, Long voletId, Long tacheId,
                                   Long sujetId, MultipartFile file) throws IOException {
        Projet projet = requireProjectAccess(currentUser, projetId);

        Volet volet = voletId == null ? null : voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));
        if (volet == null && ("CLIENT".equalsIgnoreCase(currentUser.getRole())
                || "PARTENAIRE".equalsIgnoreCase(currentUser.getRole()))) {
            throw new IllegalArgumentException("Sélectionnez le volet auquel rattacher le document.");
        }
        if (volet != null) {
            if (volet.getProjet() == null || !volet.getProjet().getId().equals(projetId)) {
                throw new SecurityException("Ce volet n'appartient pas à ce projet.");
            }
            projectService.verifyVoletAccess(volet, currentUser);
            if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) {
                throw new SecurityException("Ce volet est fermé et son historique est en lecture seule.");
            }
        }

        WorkflowEtape sujet = null;
        if (sujetId != null) {
            sujet = workflowEtapeRepository.findById(sujetId)
                    .orElseThrow(() -> new IllegalArgumentException("Sujet introuvable."));
            if (sujet.getVolet() == null || !sujet.getVolet().getProjet().getId().equals(projetId)
                    || (volet != null && !sujet.getVolet().getId().equals(volet.getId()))) {
                throw new SecurityException("Ce sujet n'appartient pas au volet sélectionné.");
            }
            if (volet == null) volet = sujet.getVolet();
            projectService.verifyVoletAccess(volet, currentUser);
        }
        Tache tache = null;
        if (tacheId != null) {
            tache = tacheRepository.findById(tacheId)
                    .orElseThrow(() -> new IllegalArgumentException("Tâche introuvable."));
            if (tache.getProjet() == null || !tache.getProjet().getId().equals(projetId)
                    || tache.getVolet() == null || volet == null || !tache.getVolet().getId().equals(volet.getId())) {
                throw new SecurityException("Cette tâche n'appartient pas au volet sélectionné.");
            }
        }

        if (isProjetCloture(projet) || (volet != null && !"ACTIF".equalsIgnoreCase(volet.getStatut()))) {
            throw new SecurityException("Le projet ou le volet est fermé, dépôt impossible.");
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
                .volet(volet)
                .tache(tache)
                .sujetId(sujetId)
                .nom(originalName)
                .cheminStockage(filePath.toString())
                .typeMime(file.getContentType())
                .taille(file.getSize())
                .deposePar(currentUser)
                .build();

        doc = documentRepository.save(doc);

        if (sujet != null && !"VALIDEE".equalsIgnoreCase(sujet.getStatut())) {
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
        Projet projet = requireProjectAccess(currentUser, projetId);
        List<Document> documents;
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole()) || "PARTENAIRE".equalsIgnoreCase(currentUser.getRole())) {
            Volet visible = findVisibleVolet(projet, currentUser);
            documents = documentRepository.findByProjetIdAndVoletIdAndSupprime(projetId, visible.getId(), false);
        } else {
            documents = documentRepository.findByProjetIdAndSupprimeOrderByCreatedAtDesc(projetId, false);
        }
        return documents
                .stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> getByProjetAndVolet(Utilisateur currentUser, Long projetId, Long voletId) {
        Projet projet = requireProjectAccess(currentUser, projetId);
        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));
        if (volet.getProjet() == null || !volet.getProjet().getId().equals(projet.getId())) {
            throw new SecurityException("Ce volet n'appartient pas à ce projet.");
        }
        projectService.verifyVoletAccess(volet, currentUser);
        if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) throw new SecurityException("Ce volet est fermé.");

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
        Projet projet = projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
        projectService.verifyAccess(projet, currentUser);
        return projet;
    }

    private Volet findVisibleVolet(Projet projet, Utilisateur user) {
        String type = "CLIENT".equalsIgnoreCase(user.getRole()) ? "CLIENT" : "PARTENAIRE";
        return projet.getVolets().stream()
                .filter(v -> type.equalsIgnoreCase(v.getType()) && "ACTIF".equalsIgnoreCase(v.getStatut()))
                .filter(v -> "CLIENT".equals(type) || (v.getPartenaire() != null && v.getPartenaire().getId().equals(user.getId())))
                .findFirst().orElseThrow(() -> new SecurityException("Aucun volet actif accessible."));
    }

    private void requireDocumentAccess(Utilisateur currentUser, Document doc) {
        Projet projet = doc.getProjet();
        projectService.verifyAccess(projet, currentUser);
        if (doc.getVolet() != null) projectService.verifyVoletAccess(doc.getVolet(), currentUser);
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            if (doc.getVolet() == null || !"CLIENT".equalsIgnoreCase(doc.getVolet().getType())) {
                throw new SecurityException("Accès non autorisé.");
            }
            return;
        }
        if ("PARTENAIRE".equalsIgnoreCase(currentUser.getRole())
                && (doc.getVolet() == null || !"PARTENAIRE".equalsIgnoreCase(doc.getVolet().getType())
                    || doc.getVolet().getPartenaire() == null
                    || !doc.getVolet().getPartenaire().getId().equals(currentUser.getId()))) {
            throw new SecurityException("Accès non autorisé à ce document.");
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
