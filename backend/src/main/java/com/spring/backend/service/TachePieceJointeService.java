package com.spring.backend.service;

import com.spring.backend.dto.project.TachePieceJointeResponse;
import com.spring.backend.entity.*;
import com.spring.backend.repository.TachePieceJointeRepository;
import com.spring.backend.repository.TacheRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

@Service @RequiredArgsConstructor
public class TachePieceJointeService {
    private static final long MAX_SIZE = 10L * 1024 * 1024;
    private static final Set<String> ALLOWED = Set.of("pdf","png","jpg","jpeg","gif","webp","bmp","doc","docx","xls","xlsx","ppt","pptx");
    private final TacheRepository tacheRepository;
    private final TachePieceJointeRepository pieceRepository;
    private final DocumentService documentService;
    private final ProjectService projectService;

    @Transactional
    public TachePieceJointeResponse upload(Utilisateur user, Long taskId, MultipartFile file, Long commentaireId) throws IOException {
        Tache task = findTask(taskId); verifyAccess(user, task, true); validate(file);
        String name = Path.of(Optional.ofNullable(file.getOriginalFilename()).orElse("piece-jointe")).getFileName().toString();
        String path = documentService.storeTaskFile(task.getProjet().getId(), file);
        TachePieceJointe saved = pieceRepository.save(TachePieceJointe.builder().tache(task).commentaireId(commentaireId)
                .nomOriginal(name).cheminStockage(path).typeMime(file.getContentType()).taille(file.getSize()).uploadedBy(user).build());
        documentService.registerTaskAttachmentDocument(task, user, name, path, file.getContentType(), file.getSize());
        return response(saved);
    }

    @Transactional(readOnly = true)
    public List<TachePieceJointeResponse> list(Utilisateur user, Long taskId) {
        Tache task = findTask(taskId); verifyAccess(user, task, false);
        return pieceRepository.findByTacheIdOrderByCreatedAtAsc(taskId).stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public Download download(Utilisateur user, Long taskId, Long pieceId) throws Exception {
        Tache task = findTask(taskId); verifyAccess(user, task, false);
        TachePieceJointe piece = pieceRepository.findByIdAndTacheId(pieceId, taskId)
                .orElseThrow(() -> new IllegalArgumentException("Pièce jointe introuvable."));
        return new Download(response(piece), documentService.downloadStoredDemandFile(piece.getCheminStockage()));
    }

    @Transactional
    public void delete(Utilisateur user, Long taskId, Long pieceId) throws IOException {
        Tache task = findTask(taskId); verifyAccess(user, task, true);
        TachePieceJointe piece = pieceRepository.findByIdAndTacheId(pieceId, taskId)
                .orElseThrow(() -> new IllegalArgumentException("Pièce jointe introuvable."));
        if (!Objects.equals(piece.getUploadedBy().getId(), user.getId())) throw new SecurityException("Vous pouvez supprimer uniquement vos propres fichiers.");
        pieceRepository.delete(piece);
        documentService.softDeleteTaskAttachmentDocument(taskId, piece.getCheminStockage());
        Files.deleteIfExists(Path.of(piece.getCheminStockage()));
    }

    private Tache findTask(Long id) { return tacheRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Tâche introuvable.")); }
    private void verifyAccess(Utilisateur user, Tache task, boolean write) {
        if (user == null || task.getProjet() == null || task.getVolet() == null) throw new SecurityException("Accès non autorisé à cette tâche.");
        String role = Optional.ofNullable(user.getRole()).orElse("").toUpperCase(Locale.ROOT);
        if ("ENTREPRISE".equals(role)) {
            if (!Set.of("ADMIN", "MANAGER").contains(Optional.ofNullable(user.getProfil()).orElse("").toUpperCase(Locale.ROOT))) throw new SecurityException("Accès non autorisé à cette tâche.");
            projectService.verifyAccess(task.getProjet(), user);
        } else if ("CLIENT".equals(role) || "PARTENAIRE".equals(role)) {
            if (task.getResponsable() == null || !Objects.equals(task.getResponsable().getId(), user.getId())) throw new SecurityException("Cette tâche ne vous est pas attribuée.");
            String expectedVolet = "CLIENT".equals(role) ? "CLIENT" : "PARTENAIRE";
            if (!expectedVolet.equalsIgnoreCase(task.getVolet().getType())) throw new SecurityException("Accès non autorisé à ce volet.");
            projectService.verifyVoletAccess(task.getVolet(), user);
        } else throw new SecurityException("Accès non autorisé à cette tâche.");
        if (write) {
            String taskStatus = Optional.ofNullable(task.getStatut()).orElse("").toUpperCase(Locale.ROOT);
            if (Set.of("TERMINEE", "ANNULEE").contains(taskStatus)) {
                throw new TaskFilesLockedException("Tâche terminée : rouvrez-la pour modifier ses fichiers");
            }
            String status = Optional.ofNullable(task.getProjet().getStatut()).orElse("");
            if (Set.of("CLOTURE", "TERMINE", "ARCHIVE").contains(status.toUpperCase(Locale.ROOT))) throw new TaskFilesLockedException("Projet clôturé : les fichiers de tâche sont verrouillés.");
            if (!"ACTIF".equalsIgnoreCase(task.getVolet().getStatut())) throw new TaskFilesLockedException("Volet fermé : les fichiers de tâche sont verrouillés.");
        }
    }
    private void validate(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("Sélectionnez un fichier.");
        if (file.getSize() > MAX_SIZE) throw new IllegalArgumentException("Le fichier dépasse la taille maximale de 10 Mo.");
        String name = Optional.ofNullable(file.getOriginalFilename()).orElse(""); int dot = name.lastIndexOf('.');
        if (dot < 0 || !ALLOWED.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT))) throw new IllegalArgumentException("Type non autorisé. Utilisez un PDF, une image ou un fichier Office.");
    }
    private TachePieceJointeResponse response(TachePieceJointe p) {
        Utilisateur author=p.getUploadedBy(); String authorName=((author.getPrenom()==null?"":author.getPrenom())+" "+(author.getNom()==null?"":author.getNom())).trim();
        return TachePieceJointeResponse.builder().id(p.getId()).nom(p.getNomOriginal()).taille(p.getTaille()).typeMime(p.getTypeMime()).auteurId(author.getId()).auteurNom(authorName).createdAt(p.getCreatedAt()).commentaireId(p.getCommentaireId()).build();
    }
    public record Download(TachePieceJointeResponse metadata, Resource resource) {}
}
