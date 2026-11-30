package com.spring.backend.service;

import com.spring.backend.dto.audit.AuditResponse;
import com.spring.backend.entity.JournalAudit;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.JournalAuditRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class JournalAuditService {

    private final JournalAuditRepository journalAuditRepository;
    private final ProjetRepository projetRepository;
    private final UtilisateurRepository utilisateurRepository;
    private final AuditMessageFormatter auditMessageFormatter;

    @Transactional(readOnly = true)
    public List<AuditResponse> getHistoriqueByProject(Utilisateur currentUser, Long projetId) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new SecurityException("Authentification requise.");
        }
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("L'historique du projet est réservé à l'équipe entreprise.");
        }

        var projet = projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));

        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil()) && !projet.hasManager(currentUser.getId())) {
            throw new SecurityException("Accès refusé : ce projet ne vous est pas assigné.");
        }

        return journalAuditRepository.findByProjetIdOrderByCreatedAtDesc(projetId)
                .stream()
                .filter(audit -> "ADMIN".equalsIgnoreCase(currentUser.getProfil())
                        || !isSensitiveMessageAudit(audit))
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<AuditResponse> getHistoriqueEntreprise(Utilisateur currentUser) {
        verifyAdmin(currentUser);
        return journalAuditRepository.findByEntrepriseIdOrderByCreatedAtDesc(currentUser.getEntreprise().getId())
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAuditPage(Utilisateur user, String q, Long utilisateurId, String role,
            String categorie, Long projetId, LocalDate du, LocalDate au, int page, int taille, String tri) {
        verifyAdmin(user);
        String query = q == null ? "" : q.trim().toLowerCase(java.util.Locale.ROOT);
        List<AuditResponse> all = getHistoriqueEntreprise(user);
        List<AuditResponse> filtered = all.stream()
                .filter(a -> utilisateurId == null || ("SYSTEME".equalsIgnoreCase(a.getCategorie()) ? utilisateurId == 0 : utilisateurId.equals(a.getUtilisateurId())))
                .filter(a -> role == null || role.isBlank() || role.equalsIgnoreCase(a.getUtilisateurRoleLabel()))
                .filter(a -> categorie == null || categorie.isBlank() || categorie.equalsIgnoreCase(a.getCategorie()))
                .filter(a -> projetId == null || projetId.equals(a.getProjetId()))
                .filter(a -> du == null || a.getCreatedAt() != null && !a.getCreatedAt().toLocalDate().isBefore(du))
                .filter(a -> au == null || a.getCreatedAt() != null && !a.getCreatedAt().toLocalDate().isAfter(au))
                .filter(a -> query.isBlank() || contains(a.getDescription(), query) || contains(a.getUtilisateurNom(), query)
                        || contains(a.getUtilisateurEmail(), query) || contains(a.getProjetNom(), query) || contains(a.getDetail(), query))
                .sorted("dateAsc".equalsIgnoreCase(tri) ? Comparator.comparing(AuditResponse::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                        : Comparator.comparing(AuditResponse::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
        int safeSize = Math.max(1, Math.min(100, taille)); int safePage = Math.max(0, page);
        int from = Math.min(filtered.size(), safePage * safeSize); int to = Math.min(filtered.size(), from + safeSize);
        List<Map<String, Object>> userOptions = all.stream().filter(a -> a.getUtilisateurId() != null).collect(Collectors.toMap(
                AuditResponse::getUtilisateurId, a -> Map.<String, Object>of("id", a.getUtilisateurId(), "nom", Objects.toString(a.getUtilisateurNom(), ""), "role", Objects.toString(a.getUtilisateurRoleLabel(), "")), (first, ignored) -> first, java.util.LinkedHashMap::new)).values().stream().toList();
        List<Map<String, Object>> projectOptions = all.stream().filter(a -> a.getProjetId() != null).collect(Collectors.toMap(
                AuditResponse::getProjetId, a -> Map.<String, Object>of("id", a.getProjetId(), "nom", Objects.toString(a.getProjetNom(), "")), (first, ignored) -> first, java.util.LinkedHashMap::new)).values().stream().toList();
        return Map.of("items", filtered.subList(from, to), "total", filtered.size(), "page", safePage, "taille", safeSize,
                "utilisateurs", userOptions, "projets", projectOptions);
    }

    @Transactional(readOnly = true)
    public String exportAuditCsv(Utilisateur user, String q, Long utilisateurId, String role, String categorie,
            Long projetId, LocalDate du, LocalDate au, String tri) {
        Map<String, Object> result = getAuditPage(user, q, utilisateurId, role, categorie, projetId, du, au, 0, 100, tri);
        @SuppressWarnings("unchecked") List<AuditResponse> rows = new java.util.ArrayList<>((List<AuditResponse>) result.get("items"));
        int total = (Integer) result.get("total");
        for (int page = 1; page * 100 < total; page++) {
            @SuppressWarnings("unchecked") List<AuditResponse> more = (List<AuditResponse>) getAuditPage(user, q, utilisateurId, role, categorie, projetId, du, au, page, 100, tri).get("items");
            rows.addAll(more);
        }
        StringBuilder csv = new StringBuilder("Date,Utilisateur,Email,Rôle,Catégorie,Description,Projet,Détail\r\n");
        rows.forEach(a -> csv.append(csv(a.getCreatedAt())).append(',').append(csv(a.getUtilisateurNom())).append(',')
                .append(csv(a.getUtilisateurEmail())).append(',').append(csv(a.getUtilisateurRoleLabel())).append(',')
                .append(csv(a.getCategorie())).append(',').append(csv(a.getDescription())).append(',')
                .append(csv(a.getProjetNom())).append(',').append(csv(a.getDetail())).append("\r\n"));
        return csv.toString();
    }
    private boolean contains(String value, String q) { return value != null && value.toLowerCase(java.util.Locale.ROOT).contains(q); }
    private String csv(Object value) { String s = value == null ? "" : String.valueOf(value); return "\"" + s.replace("\"", "\"\"").replace("\r", " ").replace("\n", " ") + "\""; }

    @Transactional
    public void logUserAction(Utilisateur user, Long projetId, Long voletId,
                              String action, String entiteType, Long entiteId, String details) {
        if (user == null || user.getEntreprise() == null) {
            return;
        }
        logAction(user.getEntreprise().getId(), user.getId(), projetId, voletId, action, entiteType, entiteId, details, null);
    }

    @Transactional
    public void logAction(Long entrepriseId, Long userId, Long projetId, Long voletId,
                          String action, String entiteType, Long entiteId, String details, String ip) {
        JournalAudit audit = JournalAudit.builder()
                .entrepriseId(entrepriseId)
                .utilisateurId(userId)
                .projetId(projetId)
                .voletId(voletId)
                .action(action)
                .entiteType(entiteType)
                .entiteId(entiteId)
                .details(details)
                .ip(ip)
                .build();
        journalAuditRepository.save(audit);
    }

    private void verifyAdmin(Utilisateur user) {
        if (user == null || user.getEntreprise() == null) {
            throw new SecurityException("Authentification requise.");
        }
        if (!"ADMIN".equalsIgnoreCase(user.getProfil())) {
            throw new SecurityException("Le journal d'audit est réservé à l'administrateur.");
        }
    }

    private boolean isSensitiveMessageAudit(JournalAudit audit) {
        return audit != null && ("MESSAGE_MODIFIE".equals(audit.getAction())
                || "MESSAGE_SUPPRIME".equals(audit.getAction()));
    }

    private AuditResponse toResponse(JournalAudit audit) {
        Utilisateur actor = audit.getUtilisateurId() != null
                ? utilisateurRepository.findById(audit.getUtilisateurId()).orElse(null)
                : null;

        String utilisateurNom = actor != null
                ? ((actor.getPrenom() != null ? actor.getPrenom() : "") + " " + (actor.getNom() != null ? actor.getNom() : "")).trim()
                : null;
        String utilisateurEmail = actor != null ? actor.getEmail() : null;

        String projetNom = null;
        if (audit.getProjetId() != null) {
            projetNom = projetRepository.findById(audit.getProjetId())
                    .map(p -> p.getNom())
                    .orElse(null);
        }

        String actorLabel = utilisateurNom == null || utilisateurNom.isBlank() ? "Système" : utilisateurNom;
        String displayDetail = readableAuditDetails(audit);
        return AuditResponse.builder()
                .id(audit.getId())
                .action(audit.getAction())
                .entiteType(audit.getEntiteType())
                .entiteId(audit.getEntiteId())
                .details(displayDetail)
                .utilisateurNom(utilisateurNom)
                .utilisateurEmail(utilisateurEmail)
                .utilisateurRoleLabel(actor == null ? "Système" : roleLabel(actor))
                .resume(buildResume(audit.getAction(), actorLabel, projetNom, displayDetail))
                .categorie(category(audit))
                .description(auditMessageFormatter.format(audit.getAction(), actorLabel, displayDetail, projetNom))
                .detail(displayDetail)
                .utilisateurId(audit.getUtilisateurId())
                .projetId(audit.getProjetId())
                .projetNom(projetNom)
                .createdAt(audit.getCreatedAt())
                .ip(audit.getIp())
                .build();
    }

    private String readableAuditDetails(JournalAudit audit) {
        if (audit == null || audit.getDetails() == null) return null;
        if ("PROJET_INTERVENANTS_MODIFIES".equalsIgnoreCase(audit.getAction())) {
            java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("(?i)Managers=\\[([^]]*)];\\s*partenaires=\\[([^]]*)]").matcher(audit.getDetails());
            if (matcher.matches()) {
                return "Responsables : " + namesForIds(matcher.group(1), false)
                        + " ; partenaires : " + namesForIds(matcher.group(2), true);
            }
        }
        return auditMessageFormatter.readableDetail(audit.getDetails());
    }

    private String namesForIds(String rawIds, boolean partnerNames) {
        if (rawIds == null || rawIds.isBlank()) return "aucun";
        return java.util.Arrays.stream(rawIds.split(","))
                .map(String::trim).filter(value -> value.matches("\\d+"))
                .map(Long::valueOf).map(utilisateurRepository::findById).flatMap(java.util.Optional::stream)
                .map(user -> {
                    if (partnerNames && user.getRaisonSociale() != null && !user.getRaisonSociale().isBlank()) return user.getRaisonSociale();
                    return ((user.getPrenom() == null ? "" : user.getPrenom()) + " " + (user.getNom() == null ? "" : user.getNom())).trim();
                }).filter(name -> !name.isBlank()).collect(Collectors.collectingAndThen(Collectors.toList(), names -> names.isEmpty() ? "aucun" : String.join(", ", names)));
    }

    private String category(JournalAudit a) {
        String action = a.getAction() == null ? "" : a.getAction().toUpperCase(java.util.Locale.ROOT);
        if ("EXPORT".equals(action)) return "EXPORT";
        if (action.contains("CONNEXION") || action.contains("INSCRIPTION")) return "CONNEXION";
        if (action.contains("TACHE")) return "TACHE";
        if (action.contains("DOCUMENT") || "UPLOAD".equals(action) || "SUPPRESSION".equals(action) || action.startsWith("LIVRABLE")) return "DOCUMENT";
        if (action.contains("REUNION")) return "REUNION";
        if (action.contains("DEMANDE")) return "DEMANDE";
        if (action.contains("PROJET") || action.contains("WORKFLOW") || action.contains("SUJET") || action.contains("PARTENAIRE")) return "PROJET";
        if (a.getUtilisateurId() == null || "SYSTEM".equalsIgnoreCase(a.getEntiteType())) return "SYSTEME";
        return "SYSTEME";
    }

    private String buildDescription(JournalAudit a, String actor, String project) {
        String action = a.getAction() == null ? "" : a.getAction().toUpperCase(java.util.Locale.ROOT);
        String detail = a.getDetails();
        String safeDetail = detail == null || detail.isBlank() || detail.stripLeading().startsWith("{") || detail.stripLeading().startsWith("[") ? null : detail.trim();
        if ("TACHE_STATUT".equals(action) && safeDetail != null) safeDetail = translateStatuses(safeDetail);
        String target = safeDetail == null ? "" : " « " + safeDetail + " »";
        String projectSuffix = project == null ? "" : " pour le projet « " + project + " »";
        String verb = switch (action) {
            case "PROJET_CLOTURE" -> "a clôturé le projet";
            case "LIVRABLE_SOUMIS", "LIVRABLE_VERSION_SOUMISE" -> "a soumis un livrable";
            case "LIVRABLE_ACCEPTE" -> "a accepté un livrable";
            case "LIVRABLE_CORRECTION_DEMANDEE" -> "a demandé une correction de livrable";
            case "TACHE_CREEE" -> "a créé une tâche";
            case "TACHE_STATUT" -> "a modifié le statut d’une tâche";
            case "REUNION_CREEE" -> "a créé une réunion";
            case "REUNION_MODIFIEE" -> "a modifié une réunion";
            case "CONNEXION" -> "s’est connecté(e)";
            case "PROJET_CREE" -> "a créé un projet";
            case "EXPORT" -> "a exporté des données";
            case "UPLOAD" -> "a ajouté un document";
            case "SUPPRESSION" -> "a supprimé un document";
            case "DEMANDE_CREEE" -> "a créé une demande";
            default -> humanAction(action);
        };
        if ("EXPORT".equals(action)) return actor + " " + describeExport(safeDetail) + ".";
        return actor + " " + verb + target + projectSuffix + ".";
    }
    private String describeExport(String detail) {
        if (detail == null) return "a exporté des données";
        String clean = detail.trim();
        java.util.regex.Matcher export = java.util.regex.Pattern.compile("(?i)Export\\s+(CSV|PDF)\\s+du\\s+(.+?)(?:\\.\\s*Filtres?:|$)").matcher(clean);
        String summary = export.find() ? "a exporté " + export.group(1).toUpperCase(java.util.Locale.ROOT) + " du " + export.group(2).trim() : "a exporté des données";
        java.util.regex.Matcher filters = java.util.regex.Pattern.compile("(?i)Filtres?:\\s*(.+)$").matcher(clean);
        return filters.find() ? summary + " (filtres : " + filters.group(1).trim() + ")" : summary;
    }
    private String translateStatuses(String value) {
        return value.replace("A_FAIRE", "À faire").replace("EN_COURS", "En cours")
                .replace("TERMINEE", "Terminée").replace("EN_ATTENTE_VALIDATION", "En attente de validation")
                .replace("ANNULEE", "Annulée").replace("CLOTUREE", "Clôturée").replace("_", " ");
    }
    private String humanAction(String action) {
        if (action.isBlank()) return "a réalisé une action";
        String normalized = action.toLowerCase(java.util.Locale.ROOT).replace('_', ' ');
        if (normalized.endsWith("cree") || normalized.endsWith("creee")) return "a créé un élément";
        if (normalized.endsWith("modifie") || normalized.endsWith("modifiee")) return "a modifié un élément";
        if (normalized.endsWith("supprime") || normalized.endsWith("supprimee")) return "a supprimé un élément";
        if (normalized.startsWith("workflow decision")) return "a pris une décision de validation";
        return "a réalisé une action";
    }

    private String roleLabel(Utilisateur u) {
        if (u == null) return null;
        if ("CLIENT".equalsIgnoreCase(u.getRole())) return "Client";
        if ("PARTENAIRE".equalsIgnoreCase(u.getRole())) return "Partenaire";
        if ("ADMIN".equalsIgnoreCase(u.getProfil())) return "Administrateur";
        if ("MANAGER".equalsIgnoreCase(u.getProfil())) return "Manager";
        return "Collaborateur";
    }

    private String buildResume(String action, String who, String projetNom, String details) {
        String actor = (who != null && !who.isBlank()) ? who : "Un utilisateur";
        String cible = (details != null && !details.isBlank()) ? details : null;
        String projet = (projetNom != null && !projetNom.isBlank()) ? " (projet « " + projetNom + " »)" : "";

        if (action == null) {
            return actor + " a effectué une action.";
        }

        return switch (action) {
            case "CONNEXION" -> actor + " s'est connecté(e).";
            case "INSCRIPTION" -> actor + " a créé le compte entreprise" + (cible != null ? " « " + cible + " »" : "") + ".";
            case "CLIENT_CREE" -> actor + " a créé le compte client" + suffix(cible) + ".";
            case "CLIENT_MODIFIE" -> actor + " a modifié le compte client" + suffix(cible) + ".";
            case "CLIENT_STATUT" -> actor + " a changé le statut du client" + suffix(cible) + ".";
            case "CLIENT_MDP_REINITIALISE" -> actor + " a réinitialisé le mot de passe du client" + suffix(cible) + ".";
            case "PARTENAIRE_CREE" -> actor + " a créé le compte partenaire" + suffix(cible) + ".";
            case "PARTENAIRE_MODIFIE" -> actor + " a modifié le compte partenaire" + suffix(cible) + ".";
            case "PARTENAIRE_STATUT" -> actor + " a changé le statut du partenaire" + suffix(cible) + ".";
            case "PARTENAIRE_MDP_REINITIALISE" -> actor + " a réinitialisé le mot de passe du partenaire" + suffix(cible) + ".";
            case "MANAGER_CREE" -> actor + " a créé le compte manager" + suffix(cible) + ".";
            case "MANAGER_MODIFIE" -> actor + " a modifié le compte manager" + suffix(cible) + ".";
            case "MANAGER_STATUT" -> actor + " a changé le statut du manager" + suffix(cible) + ".";
            case "MANAGER_MDP_REINITIALISE" -> actor + " a réinitialisé le mot de passe du manager" + suffix(cible) + ".";
            case "MANAGER_SUPPRIME" -> actor + " a supprimé ou désactivé le manager" + suffix(cible) + ".";
            case "PROJET_CREE" -> actor + " a créé le projet" + suffix(cible) + ".";
            case "DEMANDE_CONVERTIE" -> actor + " a converti la demande" + suffix(cible) + " en projet.";
            case "PROJET_STATUT" -> actor + " a changé le statut du projet" + suffix(cible != null ? cible : projetNom) + ".";
            case "WORKFLOW_DECISION" -> actor + " a pris une décision de workflow" + suffix(cible) + projet + ".";
            case "SUJET_CREE" -> actor + " a créé l'étape" + suffix(cible) + projet + ".";
            case "SOUMIS_VALIDATION" -> actor + " a soumis une étape à validation" + suffix(cible) + projet + ".";
            case "VALIDE" -> actor + " a validé l'étape" + suffix(cible) + projet + ".";
            case "VALIDATION_PARTIELLE" -> actor + " a signé la validation partielle (1/2) de l'étape" + suffix(cible) + projet + ".";
            case "REOUVERTURE" -> actor + " a demandé une révision de l'étape" + suffix(cible) + projet + ".";
            case "MESSAGE" -> actor + " a envoyé un message sur l'étape" + suffix(cible) + projet + ".";
            case "MESSAGE_SUPPRIME" -> actor + " a supprimé un message" + suffix(cible) + projet + ".";
            case "WORKFLOW_MODELE_CREE" -> actor + " a créé le modèle de workflow" + suffix(cible) + ".";
            case "WORKFLOW_MODELE_MODIFIE" -> actor + " a modifié le modèle de workflow" + suffix(cible) + ".";
            case "WORKFLOW_MODELE_SUPPRIME" -> actor + " a supprimé le modèle de workflow" + suffix(cible) + ".";
            case "WORKFLOW_APPLIQUE" -> actor + " a appliqué un modèle de workflow" + suffix(cible) + projet + ".";
            case "TACHE_CREEE" -> actor + " a créé la tâche" + suffix(cible) + projet + ".";
            case "TACHE_STATUT" -> actor + " a changé le statut de la tâche" + suffix(cible) + ".";
            case "REUNION_CREEE" -> actor + " a créé la réunion" + suffix(cible) + projet + ".";
            case "REUNION_MODIFIEE" -> actor + " a modifié la réunion" + suffix(cible) + projet + ".";
            case "REUNION_REPONSE" -> actor + " a répondu à une invitation de réunion" + suffix(cible) + ".";
            case "UPLOAD" -> actor + " a déposé un document" + suffix(cible) + projet + ".";
            case "SUPPRESSION" -> actor + " a supprimé un document" + suffix(cible) + projet + ".";
            default -> actor + " a effectué l'action « " + action + " »" + suffix(cible) + ".";
        };
    }

    private String suffix(String cible) {
        return cible != null ? " « " + cible + " »" : "";
    }
}
