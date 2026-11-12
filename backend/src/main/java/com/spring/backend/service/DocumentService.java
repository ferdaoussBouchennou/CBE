package com.spring.backend.service;

import com.spring.backend.dto.document.DocumentResponse;
import com.spring.backend.dto.document.DocumentSearchResponse;
import com.spring.backend.entity.Document;
import com.spring.backend.entity.DemandePieceJointe;
import com.spring.backend.entity.EchangeEvenement;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Reunion;
import com.spring.backend.entity.Tache;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.entity.WorkflowEtape;
import com.spring.backend.repository.DocumentRepository;
import com.spring.backend.repository.DemandePieceJointeRepository;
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
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class DocumentService {

    private final DocumentRepository documentRepository;
    private final DemandePieceJointeRepository demandePieceJointeRepository;
    private final ProjetRepository projetRepository;
    private final TacheRepository tacheRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final EchangeEvenementRepository echangeEvenementRepository;
    private final JournalAuditService auditService;
    private final ProjectService projectService;
    private final ReunionService reunionService;

    @Value("${app.upload.dir:uploads/documents}")
    private String uploadDir;

    /** Stores an attachment in the same private upload root used by project documents. */
    public String storeDemandeFile(MultipartFile file) throws IOException {
        String original = file.getOriginalFilename();
        String safeName = original == null || original.isBlank() ? "piece-jointe" : Paths.get(original).getFileName().toString();
        Path directory = Paths.get(uploadDir, "demandes");
        Files.createDirectories(directory);
        Path destination = directory.resolve(UUID.randomUUID() + "_" + safeName);
        Files.copy(file.getInputStream(), destination, StandardCopyOption.REPLACE_EXISTING);
        return destination.toString();
    }

    public Resource downloadStoredDemandFile(String storedPath) throws MalformedURLException {
        Resource resource = new UrlResource(Paths.get(storedPath).toUri());
        if (!resource.exists()) throw new IllegalArgumentException("Fichier introuvable sur le serveur.");
        return resource;
    }

    public String storeTaskFile(Long projetId, MultipartFile file) throws IOException {
        String original = file.getOriginalFilename();
        String safeName = original == null || original.isBlank() ? "piece-jointe" : Paths.get(original).getFileName().toString();
        Path directory = Paths.get(uploadDir, String.valueOf(projetId), "taches");
        Files.createDirectories(directory);
        Path destination = directory.resolve(UUID.randomUUID() + "_" + safeName);
        Files.copy(file.getInputStream(), destination, StandardCopyOption.REPLACE_EXISTING);
        return destination.toString();
    }

    @Transactional
    public void registerTaskAttachmentDocument(Tache task, Utilisateur uploader, String name, String path, String mime, long size) {
        documentRepository.save(Document.builder().projet(task.getProjet()).volet(task.getVolet()).tache(task)
                .nom(name).cheminStockage(path).typeMime(mime).taille(size).deposePar(uploader).build());
    }

    @Transactional
    public void softDeleteTaskAttachmentDocument(Long taskId, String path) {
        documentRepository.findFirstByTacheIdAndCheminStockage(taskId, path).ifPresent(document -> {
            document.setSupprime(true); documentRepository.save(document);
        });
    }

    /** Copies demand attachments into the project's normal document collection. */
    @Transactional
    public void copyDemandFilesToProject(List<DemandePieceJointe> pieces, Projet projet, Tache tache) throws IOException {
        if (pieces == null || pieces.isEmpty()) return;
        Volet volet = tache != null ? tache.getVolet()
                : voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT")
                    .orElseThrow(() -> new IllegalStateException("Le volet client du projet est introuvable."));
        Path directory = Paths.get(uploadDir, String.valueOf(projet.getId()));
        Files.createDirectories(directory);
        List<Document> copies = new ArrayList<>();
        for (DemandePieceJointe piece : pieces) {
            Path source = Paths.get(piece.getCheminStockage());
            if (!Files.exists(source)) throw new IllegalStateException("La pièce jointe « " + piece.getNomOriginal() + " » est introuvable.");
            Path copy = directory.resolve(UUID.randomUUID() + "_" + Paths.get(piece.getNomOriginal()).getFileName());
            Files.copy(source, copy, StandardCopyOption.REPLACE_EXISTING);
            copies.add(Document.builder().projet(projet).volet(volet).tache(tache)
                    .nom(piece.getNomOriginal()).cheminStockage(copy.toString())
                    .typeMime(piece.getTypeMime()).taille(piece.getTaille())
                    .deposePar(piece.getUploadedBy()).build());
        }
        documentRepository.saveAll(copies);
    }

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
            String taskStatus = tache.getStatut() == null ? "" : tache.getStatut().toUpperCase(Locale.ROOT);
            if (Set.of("TERMINEE", "ANNULEE").contains(taskStatus)) {
                throw new TaskFilesLockedException("Tâche terminée : rouvrez-la pour modifier ses fichiers.");
            }
        }

        if (isProjetCloture(projet)) {
            if (tache != null) throw new TaskFilesLockedException("Projet clôturé : les fichiers de tâche sont verrouillés.");
            throw new SecurityException("Le projet ou le volet est fermé, dépôt impossible.");
        }
        if (volet != null && !"ACTIF".equalsIgnoreCase(volet.getStatut())) {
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

    @Transactional
    public DocumentResponse uploadMeetingMinutes(Utilisateur currentUser, Long reunionId, MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("Sélectionnez un fichier PV à envoyer.");
        if (file.getSize() > 20L * 1024 * 1024) throw new IllegalArgumentException("Le fichier ne doit pas dépasser 20 Mo.");
        Reunion reunion = reunionService.getReunionForMinutesUpload(currentUser, reunionId);
        String originalName = file.getOriginalFilename();
        String safeName = originalName == null || originalName.isBlank()
                ? "compte-rendu" : Paths.get(originalName).getFileName().toString();
        String lowerName = safeName.toLowerCase(Locale.ROOT);
        if (!(lowerName.endsWith(".pdf") || lowerName.endsWith(".doc") || lowerName.endsWith(".docx")
                || lowerName.endsWith(".odt"))) {
            throw new IllegalArgumentException("Formats acceptés : PDF, DOC, DOCX ou ODT.");
        }

        Long projectId = reunion.getProjet() == null ? null : reunion.getProjet().getId();
        Path directory = Paths.get(uploadDir, "reunions", String.valueOf(reunionId));
        Files.createDirectories(directory);
        Path destination = directory.resolve(UUID.randomUUID() + "_" + safeName);
        Files.copy(file.getInputStream(), destination, StandardCopyOption.REPLACE_EXISTING);

        Document doc = documentRepository.save(Document.builder()
                .projet(reunion.getProjet())
                .volet(reunion.getVolet())
                .reunion(reunion)
                .nom(safeName)
                .cheminStockage(destination.toString())
                .typeMime(file.getContentType())
                .taille(file.getSize())
                .deposePar(currentUser)
                .build());

        Long entrepriseId = reunion.getEntreprise() != null ? reunion.getEntreprise().getId()
                : reunion.getProjet() != null && reunion.getProjet().getEntreprise() != null
                    ? reunion.getProjet().getEntreprise().getId() : null;
        if (entrepriseId != null) {
            auditService.logAction(entrepriseId, currentUser.getId(), projectId,
                    reunion.getVolet() == null ? null : reunion.getVolet().getId(),
                    "UPLOAD", "PV_REUNION", doc.getId(), "PV déposé : " + safeName, null);
        }
        return toResponse(doc);
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listMeetingMinutes(Utilisateur currentUser, Long reunionId) {
        reunionService.getAccessibleReunion(currentUser, reunionId);
        return documentRepository.findByReunionIdAndSupprimeOrderByCreatedAtDesc(reunionId, false)
                .stream().map(this::toResponse).collect(Collectors.toList());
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
            documents = documentRepository.findByProjetIdAndVoletIdAndSupprimeAndReunionIsNull(projetId, visible.getId(), false);
        } else {
            documents = documentRepository.findByProjetIdAndSupprimeAndReunionIsNullOrderByCreatedAtDesc(projetId, false);
        }
        List<DocumentResponse> result = documents.stream().map(this::toResponse).collect(Collectors.toList());
        result.addAll(demandAttachments(currentUser, projetId));
        return result;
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

        List<DocumentResponse> result = documentRepository.findByProjetIdAndVoletIdAndSupprimeAndReunionIsNull(projetId, voletId, false)
                .stream().map(this::toResponse).collect(Collectors.toList());
        result.addAll(demandAttachments(currentUser, projetId));
        return result;
    }

    @Transactional(readOnly = true)
    public DocumentSearchResponse search(Utilisateur user, String q, Long projetId, java.time.LocalDate du, java.time.LocalDate au,
            String origine, Long tacheId, Long sujetId, Long clientId, String deposePar, String type, Long tailleMin, Long tailleMax, String tri, int page, int taille) {
        List<DocumentResponse> docs=new ArrayList<>();
        if(projetId!=null) docs.addAll(getByProjet(user,projetId));
        else if("CLIENT".equalsIgnoreCase(user.getRole())) { docs.addAll(listMine(user)); docs.addAll(demandAttachments(user,null)); }
        else {
            for(var project:projectService.getAllProjects(user)) {
                try { docs.addAll(getByProjet(user,project.getId())); } catch (SecurityException ignored) { }
            }
            docs.addAll(demandAttachments(user,null));
        }
        String query=q==null?"":q.trim().toLowerCase(java.util.Locale.ROOT);
        java.util.stream.Stream<DocumentResponse> stream=docs.stream().filter(d->query.isBlank()||(d.getNom()!=null&&d.getNom().toLowerCase(java.util.Locale.ROOT).contains(query)))
                .filter(d->origine==null||origine.isBlank()||origine.equalsIgnoreCase(d.getOrigine()))
                .filter(d->tacheId==null||tacheId.equals(d.getTacheId()))
                .filter(d->sujetId==null||sujetId.equals(d.getSujetId()))
                .filter(d->clientId==null||clientId.equals(d.getClientId()))
                .filter(d->deposePar==null||deposePar.isBlank()||("MOI".equalsIgnoreCase(deposePar)?java.util.Objects.equals(user.getId(),d.getDeposePar()):!java.util.Objects.equals(user.getId(),d.getDeposePar())))
                .filter(d->tailleMin==null||d.getTaille()!=null&&d.getTaille()>=tailleMin)
                .filter(d->tailleMax==null||d.getTaille()!=null&&d.getTaille()<=tailleMax)
                .filter(d->type==null||type.isBlank()||matchesFileType(d,type))
                .filter(d->du==null||d.getCreatedAt()!=null&&!d.getCreatedAt().toLocalDate().isBefore(du))
                .filter(d->au==null||d.getCreatedAt()!=null&&!d.getCreatedAt().toLocalDate().isAfter(au));
        java.util.Comparator<DocumentResponse> comparator=switch(java.util.Optional.ofNullable(tri).orElse("RECENT").toUpperCase(java.util.Locale.ROOT)) {
            case "ANCIEN"->java.util.Comparator.comparing(DocumentResponse::getCreatedAt,java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder()));
            case "NOM_ASC"->java.util.Comparator.comparing(DocumentResponse::getNom,java.util.Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
            case "NOM_DESC"->java.util.Comparator.comparing(DocumentResponse::getNom,java.util.Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)).reversed();
            case "TAILLE"->java.util.Comparator.comparing(DocumentResponse::getTaille,java.util.Comparator.nullsLast(Long::compareTo));
            default->java.util.Comparator.comparing(DocumentResponse::getCreatedAt,java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder()));
        };
        List<DocumentResponse> filtered=stream.sorted(comparator).toList();int safePage=Math.max(0,page),safeSize=Math.min(100,Math.max(1,taille));int from=Math.min(filtered.size(),safePage*safeSize),to=Math.min(filtered.size(),from+safeSize);
        return DocumentSearchResponse.builder().items(filtered.subList(from,to)).page(safePage).taille(safeSize).total(filtered.size()).totalPages((int)Math.ceil((double)filtered.size()/safeSize)).build();
    }

    private boolean matchesFileType(DocumentResponse doc,String type){String mime=java.util.Optional.ofNullable(doc.getTypeMime()).orElse("").toLowerCase(java.util.Locale.ROOT);String name=java.util.Optional.ofNullable(doc.getNom()).orElse("").toLowerCase(java.util.Locale.ROOT);return switch(type.toUpperCase(java.util.Locale.ROOT)){case "PDF"->mime.contains("pdf")||name.endsWith(".pdf");case "IMAGE"->mime.startsWith("image/")||java.util.List.of(".png",".jpg",".jpeg",".gif",".webp",".bmp").stream().anyMatch(name::endsWith);case "OFFICE"->java.util.List.of(".doc",".docx",".xls",".xlsx",".ppt",".pptx").stream().anyMatch(name::endsWith);case "AUTRE"->!matchesFileType(doc,"PDF")&&!matchesFileType(doc,"IMAGE")&&!matchesFileType(doc,"OFFICE");default->true;};}

    private List<DocumentResponse> demandAttachments(Utilisateur user,Long projectId){
        List<DocumentResponse> out=new ArrayList<>();String role=java.util.Optional.ofNullable(user.getRole()).orElse("").toUpperCase(java.util.Locale.ROOT);
        for(var piece:demandePieceJointeRepository.findAll()){
            var demand=piece.getDemande();if(demand==null)continue;Long related=demand.getProjet()!=null?demand.getProjet().getId():demand.getProjetCree()!=null?demand.getProjetCree().getId():null;
            if(projectId!=null&&!java.util.Objects.equals(projectId,related))continue;
            if("CLIENT".equals(role)){if(demand.getClient()==null||!java.util.Objects.equals(user.getId(),demand.getClient().getId()))continue;}
            else if("ENTREPRISE".equals(role)){
                if(user.getEntreprise()==null||demand.getEntreprise()==null||!java.util.Objects.equals(user.getEntreprise().getId(),demand.getEntreprise().getId()))continue;
                if("MANAGER".equalsIgnoreCase(user.getProfil())&&(!"EVOLUTION".equalsIgnoreCase(demand.getType())||demand.getProjet()==null||!demand.getProjet().hasManager(user.getId())))continue;
                if(!"ADMIN".equalsIgnoreCase(user.getProfil())&&!"MANAGER".equalsIgnoreCase(user.getProfil()))continue;
            }else continue;
            String projectName=demand.getProjet()!=null?demand.getProjet().getNom():demand.getProjetCree()!=null?demand.getProjetCree().getNom():null;
            Utilisateur author=piece.getUploadedBy();String authorName=((author.getPrenom()==null?"":author.getPrenom())+" "+(author.getNom()==null?"":author.getNom())).trim();
            out.add(DocumentResponse.builder().id(-piece.getId()).projetId(related).projetNom(projectName).clientId(demand.getClient()!=null?demand.getClient().getId():null).nom(piece.getNomOriginal()).typeMime(piece.getTypeMime()).taille(piece.getTaille()).deposePar(author.getId()).deposeParNom(authorName).createdAt(piece.getCreatedAt()).origine("DEMANDE").resourceType("DEMANDE").demandeId(demand.getId()).pieceJointeId(piece.getId()).build());
        }
        return out;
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

        if (doc.getReunion() != null) {
            reunionService.getReunionForMinutesUpload(currentUser, doc.getReunion().getId());
        }

        if (doc.getTache() != null) {
            String taskStatus = doc.getTache().getStatut() == null ? "" : doc.getTache().getStatut().toUpperCase(Locale.ROOT);
            if (Set.of("TERMINEE", "ANNULEE").contains(taskStatus)) {
                throw new TaskFilesLockedException("Tâche terminée : rouvrez-la pour modifier ses fichiers");
            }
            if (isProjetCloture(doc.getProjet())) {
                throw new TaskFilesLockedException("Projet clôturé : les fichiers de tâche sont verrouillés.");
            }
        }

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
        if (doc.getReunion() != null) {
            reunionService.getAccessibleReunion(currentUser, doc.getReunion().getId());
            return;
        }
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
                .clientId(d.getProjet().getClient()!=null?d.getProjet().getClient().getId():null)
                .voletId(d.getVolet() != null ? d.getVolet().getId() : null)
                .tacheId(d.getTache() != null ? d.getTache().getId() : null)
                .reunionId(d.getReunion() != null ? d.getReunion().getId() : null)
                .nom(d.getNom())
                .typeMime(d.getTypeMime())
                .taille(d.getTaille())
                .deposePar(d.getDeposePar().getId())
                .deposeParNom(d.getDeposePar().getPrenom() + " " + d.getDeposePar().getNom())
                .createdAt(d.getCreatedAt())
                .sujetId(d.getSujetId())
                .origine(d.getReunion()!=null?"REUNION":d.getTache()!=null?"TACHE":"PROJET")
                .resourceType("DOCUMENT")
                .build();
    }
}
