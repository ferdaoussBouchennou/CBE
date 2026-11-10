package com.spring.backend.service;

import com.spring.backend.dto.demande.DemandePieceJointeResponse;
import com.spring.backend.entity.DemandePieceJointe;
import com.spring.backend.entity.DemandeProjet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.DemandePieceJointeRepository;
import com.spring.backend.repository.DemandeProjetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DemandePieceJointeService {
    private static final long MAX_SIZE = 10L * 1024 * 1024;
    private static final Set<String> EXTENSIONS = Set.of(
            "pdf", "png", "jpg", "jpeg", "gif", "webp", "bmp",
            "doc", "docx", "xls", "xlsx", "ppt", "pptx");

    private final DemandeProjetRepository demandeRepository;
    private final DemandePieceJointeRepository pieceRepository;
    private final DocumentService documentService;

    @Transactional
    public DemandePieceJointeResponse upload(Utilisateur user, Long demandeId, MultipartFile file) throws IOException {
        DemandeProjet demande = findDemande(demandeId);
        if (user == null || !"CLIENT".equalsIgnoreCase(user.getRole())
                || demande.getClient() == null || !demande.getClient().getId().equals(user.getId())) {
            throw new SecurityException("Seul le client auteur peut joindre un fichier à cette demande.");
        }
        validateFile(file);
        String nom = file.getOriginalFilename() == null ? "piece-jointe" : file.getOriginalFilename();
        String path = documentService.storeDemandeFile(file);
        DemandePieceJointe saved = pieceRepository.save(DemandePieceJointe.builder()
                .demande(demande).nomOriginal(nom).cheminStockage(path)
                .typeMime(file.getContentType()).taille(file.getSize()).uploadedBy(user).build());
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public Resource download(Utilisateur user, Long demandeId, Long pieceId) throws Exception {
        DemandeProjet demande = findDemande(demandeId);
        verifyReadAccess(user, demande);
        DemandePieceJointe piece = pieceRepository.findByIdAndDemandeId(pieceId, demandeId)
                .orElseThrow(() -> new IllegalArgumentException("Pièce jointe introuvable."));
        return documentService.downloadStoredDemandFile(piece.getCheminStockage());
    }

    @Transactional(readOnly = true)
    public DemandePieceJointeResponse getMetadata(Utilisateur user, Long demandeId, Long pieceId) {
        DemandeProjet demande = findDemande(demandeId);
        verifyReadAccess(user, demande);
        return pieceRepository.findByIdAndDemandeId(pieceId, demandeId).map(this::toResponse)
                .orElseThrow(() -> new IllegalArgumentException("Pièce jointe introuvable."));
    }

    private DemandeProjet findDemande(Long id) {
        return demandeRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Demande introuvable."));
    }

    private void verifyReadAccess(Utilisateur user, DemandeProjet demande) {
        if (user == null || user.getEntreprise() == null || demande.getEntreprise() == null
                || !user.getEntreprise().getId().equals(demande.getEntreprise().getId())) {
            throw new SecurityException("Accès non autorisé à cette pièce jointe.");
        }
        String role = user.getRole() == null ? "" : user.getRole().toUpperCase(Locale.ROOT);
        if ("CLIENT".equals(role) && demande.getClient() != null
                && demande.getClient().getId().equals(user.getId())) return;
        if ("ENTREPRISE".equals(role) && "ADMIN".equalsIgnoreCase(user.getProfil())) return;
        if ("ENTREPRISE".equals(role) && "MANAGER".equalsIgnoreCase(user.getProfil())
                && "EVOLUTION".equalsIgnoreCase(demande.getType()) && demande.getProjet() != null
                && demande.getProjet().hasManager(user.getId())) return;
        throw new SecurityException("Accès non autorisé à cette pièce jointe.");
    }

    private void validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("Sélectionnez un fichier à joindre.");
        if (file.getSize() > MAX_SIZE) throw new IllegalArgumentException("Le fichier dépasse la taille maximale de 10 Mo.");
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        int dot = name.lastIndexOf('.');
        String extension = dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (!EXTENSIONS.contains(extension)) {
            throw new IllegalArgumentException("Type de fichier non autorisé. Joignez un PDF, une image ou un fichier Office.");
        }
    }

    private DemandePieceJointeResponse toResponse(DemandePieceJointe piece) {
        return DemandePieceJointeResponse.builder().id(piece.getId()).nom(piece.getNomOriginal())
                .taille(piece.getTaille()).build();
    }
}
