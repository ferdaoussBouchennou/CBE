package com.spring.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spring.backend.dto.document.DocumentResponse;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;

@Service @RequiredArgsConstructor @Slf4j
public class ProjectLifecycleService {
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final LivrableRepository livrableRepository;
    private final LivrableVersionRepository versionRepository;
    private final DossierClotureRepository dossierRepository;
    private final DocumentRepository documentRepository;
    private final TacheRepository tacheRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final DocumentService documentService;
    private final ProjectService projectService;
    private final JournalAuditService auditService;
    private final ObjectMapper objectMapper;
    private final ClosurePdfService closurePdfService;

    @Transactional(readOnly = true)
    public List<Map<String,Object>> listDeliverables(Long projectId, Utilisateur user) {
        Projet project = project(projectId, user);
        return livrableRepository.findByProjetIdOrderByCreatedAtDesc(project.getId()).stream()
                .filter(d -> canSeeVolet(d.getVolet(), user))
                .map(this::deliverableMap).toList();
    }

    @Transactional
    public Map<String,Object> createDeliverable(Long projectId, Long voletId, String title, String description,
                                                String comment, MultipartFile file, Utilisateur user) throws IOException {
        Projet project = project(projectId, user); requireTeam(user);
        if (title == null || title.isBlank()) throw new IllegalArgumentException("Le titre du livrable est obligatoire.");
        if (voletId == null) throw new IllegalArgumentException("Choisissez le volet client ou partenaire destinataire.");
        Volet volet = voletRepository.findById(voletId).orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));
        if (!project.getId().equals(volet.getProjet().getId()) || !"ACTIF".equalsIgnoreCase(volet.getStatut())) throw new IllegalArgumentException("Choisissez un volet actif de ce projet.");
        DocumentResponse document = documentService.upload(user, projectId, voletId, null, null, requiredFile(file, "Joignez le fichier du livrable avant de le soumettre."));
        Document entity = documentRepository.findById(document.getId()).orElseThrow();
        Livrable deliverable = livrableRepository.save(Livrable.builder().projet(project).volet(volet)
                .titre(title.trim()).description(description).createdBy(user).statut("EN_ATTENTE").build());
        versionRepository.save(LivrableVersion.builder().livrable(deliverable).numero(1).document(entity)
                .soumisPar(user).commentaireSoumission(comment).statut("EN_ATTENTE").build());
        auditService.logUserAction(user, projectId, voletId, "LIVRABLE_SOUMIS", "LIVRABLE", deliverable.getId(), title.trim() + " · v1");
        return deliverableMap(livrableRepository.findById(deliverable.getId()).orElseThrow());
    }

    @Transactional
    public Map<String,Object> resubmit(Long deliverableId, String comment, MultipartFile file, Utilisateur user) throws IOException {
        Livrable deliverable = requireDeliverable(deliverableId, user); requireTeam(user);
        if (!"CORRECTION_REQUISE".equals(deliverable.getStatut())) throw new IllegalStateException("Une nouvelle version est possible après une demande de correction.");
        DocumentResponse response = documentService.upload(user, deliverable.getProjet().getId(), deliverable.getVolet().getId(), null, null, requiredFile(file, "Joignez le fichier de la nouvelle version avant de la soumettre."));
        Document document = documentRepository.findById(response.getId()).orElseThrow();
        int number = deliverable.getVersions().stream().mapToInt(LivrableVersion::getNumero).max().orElse(0) + 1;
        versionRepository.save(LivrableVersion.builder().livrable(deliverable).numero(number).document(document)
                .soumisPar(user).commentaireSoumission(comment).statut("EN_ATTENTE").build());
        deliverable.setStatut("EN_ATTENTE");
        auditService.logUserAction(user, deliverable.getProjet().getId(), deliverable.getVolet().getId(), "LIVRABLE_VERSION_SOUMISE", "LIVRABLE", deliverableId, deliverable.getTitre() + " · v" + number);
        return deliverableMap(deliverable);
    }

    @Transactional
    public Map<String,Object> review(Long deliverableId, String decision, String comment, Utilisateur user) {
        Livrable deliverable = requireDeliverable(deliverableId, user);
        if (!Set.of("ACCEPTE", "CORRECTION_REQUISE").contains(decision == null ? "" : decision.toUpperCase(Locale.ROOT))) throw new IllegalArgumentException("Décision invalide.");
        projectService.verifyVoletAccess(deliverable.getVolet(), user);
        if (!"CLIENT".equalsIgnoreCase(user.getRole()) && !"PARTENAIRE".equalsIgnoreCase(user.getRole())) throw new SecurityException("La décision finale est réservée au client ou au partenaire concerné.");
        LivrableVersion version = deliverable.getVersions().stream().max(Comparator.comparing(LivrableVersion::getNumero)).orElseThrow();
        if (!"EN_ATTENTE".equals(version.getStatut())) throw new IllegalStateException("Cette version a déjà reçu une réponse.");
        String status = decision.toUpperCase(Locale.ROOT);
        if ("CORRECTION_REQUISE".equals(status) && (comment == null || comment.isBlank())) {
            throw new IllegalArgumentException("Précisez les corrections à effectuer avant de renvoyer le livrable.");
        }
        version.setStatut(status); version.setCommentaireReponse(comment); version.setReponduPar(user); version.setReponduLe(LocalDateTime.now());
        deliverable.setStatut(status);
        auditService.logUserAction(user, deliverable.getProjet().getId(), deliverable.getVolet().getId(), "ACCEPTE".equals(status) ? "LIVRABLE_ACCEPTE" : "LIVRABLE_CORRECTION_DEMANDEE", "LIVRABLE", deliverableId, deliverable.getTitre() + " · v" + version.getNumero() + (comment == null || comment.isBlank() ? "" : " · " + comment.trim()));
        return deliverableMap(deliverable);
    }

    @Transactional(readOnly = true)
    public Map<String,Object> closureReadiness(Long projectId, Utilisateur user) {
        Projet project = project(projectId, user);
        return readiness(project);
    }

    @Transactional
    public Map<String,Object> closeProject(Long projectId, Utilisateur user) {
        Projet project = project(projectId, user); requireTeam(user);
        Map<String,Object> readiness = readiness(project);
        if (!Boolean.TRUE.equals(readiness.get("ready"))) {
            @SuppressWarnings("unchecked") List<Map<String,Object>> blockers = (List<Map<String,Object>>) readiness.get("blockers");
            String details = blockers.stream().map(blocker -> String.valueOf(blocker.get("label"))).collect(java.util.stream.Collectors.joining(" ; "));
            throw new IllegalStateException("Clôture impossible pour le moment. À traiter : " + details + ".");
        }
        if (dossierRepository.findByProjetId(projectId).isPresent()) return closureDossier(projectId, user);
        Map<String,Object> dossier = new LinkedHashMap<>();
        dossier.put("projectId", project.getId()); dossier.put("projectCode", project.getCode()); dossier.put("projectName", project.getNom());
        dossier.put("closedAt", LocalDateTime.now().toString()); dossier.put("closedBy", fullName(user)); dossier.put("checklist", readiness);
        putProjectContext(dossier, project);
        dossier.put("deliverables", livrableRepository.findByProjetIdOrderByCreatedAtDesc(projectId).stream().map(this::deliverableMap).toList());
        dossier.put("tasks", tacheRepository.findByProjetIdOrderByCreatedAtDesc(projectId).stream().map(this::taskMap).toList());
        dossier.put("decisions", project.getVolets().stream().flatMap(v -> workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(v.getId()).stream()).map(this::decisionMap).toList());
        dossier.put("documents", documentRepository.findByProjetIdAndSupprimeAndReunionIsNullOrderByCreatedAtDesc(projectId, false).stream().map(this::documentMap).toList());
        String json;
        try {
            json = objectMapper.writeValueAsString(dossier);
        } catch (Exception e) {
            log.error("Erreur de sérialisation JSON du dossier de clôture pour le projet {}: {}", projectId, e.getMessage(), e);
            throw new IllegalStateException("Impossible de générer le dossier de clôture : " + e.getMessage(), e);
        }
        dossierRepository.save(DossierCloture.builder().projet(project).creePar(user).contenuJson(json).build());
        project.setStatut("ARCHIVE"); projetRepository.save(project);
        auditService.logUserAction(user, projectId, null, "PROJET_CLOTURE", "PROJET", projectId, "Dossier de clôture généré et partagé");
        return dossier;
    }

    @Transactional(readOnly = true)
    public Map<String,Object> closureDossier(Long projectId, Utilisateur user) {
        Projet project = project(projectId, user);
        DossierCloture dossier = dossierRepository.findByProjetId(projectId).orElse(null);
        if (dossier == null) return null;
        try {
            Map<String,Object> result = objectMapper.readValue(dossier.getContenuJson(), new TypeReference<>() {});
            result.put("createdAt", dossier.getCreatedAt());
            putProjectContext(result, project);
            result.putIfAbsent("tasks", tacheRepository.findByProjetIdOrderByCreatedAtDesc(projectId).stream().map(this::taskMap).toList());
            result.putIfAbsent("decisions", project.getVolets().stream().flatMap(v -> workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(v.getId()).stream()).map(this::decisionMap).toList());
            if (!"ENTREPRISE".equalsIgnoreCase(user.getRole())) {
                List<Map<String,Object>> allowedDeliverables = livrableRepository.findByProjetIdOrderByCreatedAtDesc(projectId).stream()
                        .filter(d -> canSeeVolet(d.getVolet(), user)).map(this::deliverableMap).toList();
                result.put("deliverables", allowedDeliverables);
                Set<Long> allowedVoletIds = project.getVolets().stream().filter(v -> canSeeVolet(v, user)).map(Volet::getId).collect(java.util.stream.Collectors.toSet());
                @SuppressWarnings("unchecked") List<Map<String,Object>> docs = (List<Map<String,Object>>) result.get("documents");
                result.put("documents", docs.stream().filter(d -> visibleInVolets(d, allowedVoletIds)).toList());
                @SuppressWarnings("unchecked") List<Map<String,Object>> tasks = (List<Map<String,Object>>) result.get("tasks");
                result.put("tasks", tasks.stream().filter(d -> visibleInVolets(d, allowedVoletIds)).toList());
                @SuppressWarnings("unchecked") List<Map<String,Object>> decisions = (List<Map<String,Object>>) result.get("decisions");
                result.put("decisions", decisions.stream().filter(d -> visibleInVolets(d, allowedVoletIds)).toList());
            }
            return result;
        }
        catch (Exception e) { throw new IllegalStateException("Le dossier de clôture est illisible.", e); }
    }

    @Transactional(readOnly = true)
    public byte[] closurePdf(Long projectId, Utilisateur user) {
        Map<String,Object> dossier = closureDossier(projectId, user);
        if (dossier == null) throw new IllegalStateException("Le dossier PDF sera disponible après la clôture du projet.");
        return closurePdfService.generate(dossier);
    }

    private void putProjectContext(Map<String,Object> dossier, Projet project) {
        dossier.putIfAbsent("companyName", project.getEntreprise() == null ? "—" : project.getEntreprise().getNom());
        dossier.putIfAbsent("clientName", project.getClient() == null ? "—" : fullName(project.getClient()));
        dossier.putIfAbsent("managerNames", project.getManagers() == null || project.getManagers().isEmpty()
                ? project.getManager() == null ? "—" : fullName(project.getManager())
                : project.getManagers().stream().map(this::fullName).collect(java.util.stream.Collectors.joining(", ")));
        dossier.putIfAbsent("partnerNames", project.getVolets() == null ? "Aucun" : project.getVolets().stream()
                .filter(v -> "PARTENAIRE".equalsIgnoreCase(v.getType()) && v.getPartenaire() != null)
                .map(v -> fullName(v.getPartenaire())).distinct().collect(java.util.stream.Collectors.joining(", ")));
        dossier.putIfAbsent("description", project.getDescription());
        dossier.putIfAbsent("dateDebut", project.getDateDebut());
        dossier.putIfAbsent("dateFin", project.getDateFin());
    }

    private Map<String,Object> taskMap(Tache task) {
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("id", task.getId()); result.put("titre", task.getTitre()); result.put("description", task.getDescription());
        result.put("statut", task.getStatut()); result.put("dateEcheance", task.getDateEcheance());
        result.put("responsable", task.getResponsable() == null ? null : fullName(task.getResponsable()));
        result.put("voletId", task.getVolet() == null ? null : task.getVolet().getId());
        result.put("voletType", task.getVolet() == null ? null : task.getVolet().getType());
        result.put("voletLabel", task.getVolet() == null ? "Projet" : voletLabel(task.getVolet()));
        return result;
    }

    private Map<String,Object> decisionMap(WorkflowEtape step) {
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("id", step.getId()); result.put("etape", step.getNom()); result.put("statut", step.getStatut());
        result.put("action", step.getDecisionAction()); result.put("decidePar", step.getDecisionPar() == null ? step.getTiersValidateurNom() : fullName(step.getDecisionPar()));
        result.put("date", step.getDecisionAt()); result.put("commentaire", step.getDecisionCommentaire());
        result.put("voletId", step.getVolet() == null ? null : step.getVolet().getId());
        result.put("voletType", step.getVolet() == null ? null : step.getVolet().getType());
        result.put("voletLabel", step.getVolet() == null ? "Projet" : voletLabel(step.getVolet()));
        return result;
    }

    private Map<String,Object> documentMap(Document document) {
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("name", document.getNom()); result.put("uploadedAt", document.getCreatedAt());
        result.put("voletId", document.getVolet() == null ? null : document.getVolet().getId());
        result.put("voletType", document.getVolet() == null ? null : document.getVolet().getType());
        result.put("voletLabel", document.getVolet() == null ? "Projet" : voletLabel(document.getVolet()));
        return result;
    }

    private String voletLabel(Volet volet) {
        if ("CLIENT".equalsIgnoreCase(volet.getType())) return "Volet client";
        return "Volet partenaire" + (volet.getPartenaire() == null ? "" : " — " + fullName(volet.getPartenaire()));
    }

    private boolean visibleInVolets(Map<String,Object> item, Set<Long> allowedVoletIds) {
        return item.get("voletId") instanceof Number id && allowedVoletIds.contains(id.longValue());
    }

    private Map<String,Object> readiness(Projet project) {
        List<Map<String,Object>> blockers = new ArrayList<>();
        List<Livrable> deliverables = livrableRepository.findByProjetIdOrderByCreatedAtDesc(project.getId());
        List<Tache> tasks = tacheRepository.findByProjetIdOrderByCreatedAtDesc(project.getId());
        List<WorkflowEtape> steps = project.getVolets().stream().flatMap(v -> workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(v.getId()).stream()).toList();
        long unaccepted = deliverables.stream().filter(d -> !"ACCEPTE".equals(d.getStatut())).count();
        long unfinished = tasks.stream().filter(t -> !Set.of("TERMINEE", "ANNULEE").contains(t.getStatut().toUpperCase(Locale.ROOT))).count();
        long pending = steps.stream().filter(s -> "EN_ATTENTE_VALIDATION".equalsIgnoreCase(s.getStatut())).count();
        if (unaccepted > 0) blockers.add(Map.of("code", "LIVRABLES", "label", unaccepted + " livrable(s) à faire accepter"));
        if (unfinished > 0) blockers.add(Map.of("code", "TACHES", "label", unfinished + " tâche(s) restante(s)"));
        if (pending > 0) blockers.add(Map.of("code", "DECISIONS", "label", pending + " décision(s) en attente"));
        long docs = documentRepository.findByProjetIdAndSupprimeAndReunionIsNullOrderByCreatedAtDesc(project.getId(), false).size();
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("ready", blockers.isEmpty()); result.put("blockers", blockers);
        result.put("acceptedDeliverables", deliverables.size() - unaccepted); result.put("totalDeliverables", deliverables.size());
        result.put("completedTasks", tasks.size() - unfinished); result.put("totalTasks", tasks.size());
        result.put("pendingDecisions", pending); result.put("transmittedDocuments", docs);
        return result;
    }

    private Map<String,Object> deliverableMap(Livrable d) {
        Map<String,Object> map = new LinkedHashMap<>(); map.put("id", d.getId()); map.put("titre", d.getTitre()); map.put("description", d.getDescription());
        map.put("statut", d.getStatut()); map.put("voletId", d.getVolet().getId()); map.put("voletType", d.getVolet().getType());
        map.put("versions", d.getVersions().stream().sorted(Comparator.comparing(LivrableVersion::getNumero)).map(v -> {
            Map<String,Object> version = new LinkedHashMap<>(); version.put("id", v.getId()); version.put("numero", v.getNumero()); version.put("documentId", v.getDocument().getId());
            version.put("nomFichier", v.getDocument().getNom()); version.put("statut", v.getStatut()); version.put("commentaireSoumission", v.getCommentaireSoumission());
            version.put("commentaireReponse", v.getCommentaireReponse()); version.put("soumisPar", fullName(v.getSoumisPar())); version.put("reponduPar", v.getReponduPar() == null ? null : fullName(v.getReponduPar()));
            version.put("createdAt", v.getCreatedAt()); version.put("reponduLe", v.getReponduLe()); return version;
        }).toList()); return map;
    }
    private Livrable requireDeliverable(Long id, Utilisateur user) { Livrable d = livrableRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Livrable introuvable.")); projectService.verifyAccess(d.getProjet(), user); return d; }
    private Projet project(Long id, Utilisateur user) { Projet p = projetRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Projet introuvable.")); projectService.verifyAccess(p, user); return p; }
    private void requireTeam(Utilisateur user) { if (!"ENTREPRISE".equalsIgnoreCase(user.getRole())) throw new SecurityException("Action réservée à l'équipe entreprise."); }
    private boolean canSeeVolet(Volet volet, Utilisateur user) {
        if ("CLIENT".equalsIgnoreCase(user.getRole())) return "CLIENT".equalsIgnoreCase(volet.getType());
        if ("PARTENAIRE".equalsIgnoreCase(user.getRole())) return "PARTENAIRE".equalsIgnoreCase(volet.getType()) && volet.getPartenaire() != null && volet.getPartenaire().getId().equals(user.getId());
        return true;
    }
    private MultipartFile requiredFile(MultipartFile file, String message) { if (file == null || file.isEmpty()) throw new IllegalArgumentException(message); return file; }
    private String fullName(Utilisateur user) { return ((user.getPrenom() == null ? "" : user.getPrenom()) + " " + (user.getNom() == null ? "" : user.getNom())).trim(); }
}
