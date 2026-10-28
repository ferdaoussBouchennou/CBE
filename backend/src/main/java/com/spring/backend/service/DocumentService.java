package com.spring.backend.service;

import com.spring.backend.dto.document.DocumentResponse;
import com.spring.backend.entity.Document;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.repository.DocumentRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.VoletRepository;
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
    private final JournalAuditService auditService;

    @Value("${app.upload.dir:uploads/documents}")
    private String uploadDir;

    @Transactional
    public DocumentResponse upload(Utilisateur currentUser, Long projetId, Long voletId, Long tacheId,
                                   MultipartFile file) throws IOException {
        Projet projet = projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));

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

        doc = documentRepository.save(doc);

        auditService.logAction(currentUser.getEntreprise().getId(), currentUser.getId(),
                projetId, voletId, "UPLOAD", "DOCUMENT", doc.getId(),
                "Document déposé: " + originalName, null);

        return toResponse(doc);
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> getByProjet(Utilisateur currentUser, Long projetId) {
        projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));

        return documentRepository.findByProjetIdAndSupprimeOrderByCreatedAtDesc(projetId, false)
                .stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> getByProjetAndVolet(Utilisateur currentUser, Long projetId, Long voletId) {
        projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));

        return documentRepository.findByProjetIdAndVoletIdAndSupprime(projetId, voletId, false)
                .stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Resource download(Utilisateur currentUser, Long documentId) throws MalformedURLException {
        Document doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new IllegalArgumentException("Document introuvable."));
        if (!doc.getProjet().getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
            throw new IllegalStateException("Accès non autorisé.");
        }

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
        if (!doc.getProjet().getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
            throw new IllegalStateException("Accès non autorisé.");
        }

        doc.setSupprime(true);
        documentRepository.save(doc);

        auditService.logAction(currentUser.getEntreprise().getId(), currentUser.getId(),
                doc.getProjet().getId(), null, "SUPPRESSION", "DOCUMENT", doc.getId(),
                "Document supprimé: " + doc.getNom(), null);
    }

    private DocumentResponse toResponse(Document d) {
        return DocumentResponse.builder()
                .id(d.getId())
                .projetId(d.getProjet().getId())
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
