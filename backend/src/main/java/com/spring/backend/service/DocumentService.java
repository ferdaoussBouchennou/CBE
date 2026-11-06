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
import java.util.Objects;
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
        Volet volet = resolveAuthorizedVolet(currentUser, projet, voletId);
        if (isProjetCloture(projet) || (volet != null && "FERME".equalsIgnoreCase(volet.getStatut())))
            throw new SecurityException("Le projet ou le volet est fermé, dépôt impossible.");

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

        doc.setVolet(volet);
        if (sujetId != null) {
            doc.setSujetId(sujetId);
        }

        doc = documentRepository.save(doc);

        if (sujetId != null) {
            WorkflowEtape sujet = workflowEtapeRepository.findById(sujetId).orElse(null);
            if (sujet != null && !"VALIDEE".equalsIgnoreCase(sujet.getStatut())) {
                Volet sujetVolet = sujet.getVolet();
                echangeEvenementRepository.save(EchangeEvenement.builder()
                        .sujet(sujet)
                        .volet(sujetVolet)
                        .projet(projet)
                        .auteur(currentUser)
                        .type("DOCUMENT_DEPOSE")
                        .contenu("Dépôt du document « " + originalName + " »")
                        .statutApres(sujet.getStatut())
                        .documentId(doc.getId())
                        .build());
            }
        }

        Long entrepriseId = projet.getEntreprise() != null ? projet.getEntreprise().getId()
                : currentUser.getEntreprise() != null ? currentUser.getEntreprise().getId() : null;
        auditService.logAction(entrepriseId, currentUser.getId(),
                projetId, volet != null ? volet.getId() : voletId, "UPLOAD", "DOCUMENT", doc.getId(),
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
                .stream().filter(doc -> hasDocumentAccess(currentUser, doc))
                .map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> getByProjetAndVolet(Utilisateur currentUser, Long projetId, Long voletId) {
        Projet project = requireProjectAccess(currentUser, projetId);
        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));
        if (volet.getProjet() == null || !Objects.equals(volet.getProjet().getId(), project.getId()))
            throw new IllegalArgumentException("Volet introuvable pour ce projet.");
        authorizeVolet(currentUser, project, volet);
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
        Projet project = projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
        String role = currentUser != null && currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "";
        if ("CLIENT".equals(role)) {
            if (project.getClient() == null || !Objects.equals(project.getClient().getId(), currentUser.getId()))
                throw new SecurityException("Accès non autorisé à ce projet.");
        } else if ("PARTENAIRE".equals(role)) {
            if (project.getVolets() == null || project.getVolets().stream().noneMatch(v ->
                    "PARTENAIRE".equalsIgnoreCase(v.getType()) && v.getPartenaire() != null
                            && Objects.equals(v.getPartenaire().getId(), currentUser.getId())))
                throw new SecurityException("Aucun volet partenaire ne vous est assigné dans ce projet.");
        } else {
            if (currentUser.getEntreprise() == null || project.getEntreprise() == null
                    || !Objects.equals(project.getEntreprise().getId(), currentUser.getEntreprise().getId()))
                throw new SecurityException("Ce projet n'appartient pas à votre entreprise.");
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil()) && (project.getManager() == null
                    || !Objects.equals(project.getManager().getId(), currentUser.getId())))
                throw new SecurityException("Vous n'êtes pas assigné à ce projet.");
        }
        return project;
    }

    private void requireDocumentAccess(Utilisateur currentUser, Document doc) {
        if (!hasDocumentAccess(currentUser, doc)) throw new SecurityException("Accès non autorisé à ce document.");
    }

    private boolean hasDocumentAccess(Utilisateur user, Document doc) {
        if (user == null || doc == null || doc.getProjet() == null) return false;
        Projet project = doc.getProjet();
        String role = user.getRole() != null ? user.getRole().toUpperCase() : "";
        if ("CLIENT".equals(role)) return project.getClient() != null
                && Objects.equals(project.getClient().getId(), user.getId())
                && (doc.getVolet() == null || "CLIENT".equalsIgnoreCase(doc.getVolet().getType()));
        if ("PARTENAIRE".equals(role)) return doc.getVolet() != null
                && "PARTENAIRE".equalsIgnoreCase(doc.getVolet().getType())
                && doc.getVolet().getPartenaire() != null
                && Objects.equals(doc.getVolet().getPartenaire().getId(), user.getId());
        if (user.getEntreprise() == null || project.getEntreprise() == null
                || !Objects.equals(project.getEntreprise().getId(), user.getEntreprise().getId())) return false;
        return !"MANAGER".equalsIgnoreCase(user.getProfil())
                || (project.getManager() != null && Objects.equals(project.getManager().getId(), user.getId()));
    }

    private Volet resolveAuthorizedVolet(Utilisateur user, Projet project, Long voletId) {
        Volet volet = voletId != null ? voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable.")) : null;
        String role = user.getRole() != null ? user.getRole().toUpperCase() : "";
        if (volet == null && ("CLIENT".equals(role) || "PARTENAIRE".equals(role))) {
            volet = project.getVolets() == null ? null : project.getVolets().stream().filter(v ->
                    ("CLIENT".equals(role) && "CLIENT".equalsIgnoreCase(v.getType())
                            && project.getClient() != null && Objects.equals(project.getClient().getId(), user.getId()))
                    || ("PARTENAIRE".equals(role) && "PARTENAIRE".equalsIgnoreCase(v.getType())
                            && v.getPartenaire() != null && Objects.equals(v.getPartenaire().getId(), user.getId())))
                    .findFirst().orElse(null);
        }
        if (volet != null) authorizeVolet(user, project, volet);
        return volet;
    }

    private void authorizeVolet(Utilisateur user, Projet project, Volet volet) {
        if (volet.getProjet() == null || !Objects.equals(project.getId(), volet.getProjet().getId()))
            throw new SecurityException("Le volet ne fait pas partie de ce projet.");
        String role = user.getRole() != null ? user.getRole().toUpperCase() : "";
        if ("CLIENT".equals(role) && (!"CLIENT".equalsIgnoreCase(volet.getType())
                || project.getClient() == null || !Objects.equals(project.getClient().getId(), user.getId())))
            throw new SecurityException("Accès interdit à ce volet.");
        if ("PARTENAIRE".equals(role) && (!"PARTENAIRE".equalsIgnoreCase(volet.getType())
                || volet.getPartenaire() == null || !Objects.equals(volet.getPartenaire().getId(), user.getId())))
            throw new SecurityException("Accès interdit à ce volet partenaire.");
        if ("ENTREPRISE".equals(role)) requireProjectAccess(user, project.getId());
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
