package com.spring.backend.service;

import org.springframework.stereotype.Component;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** Converts persisted audit codes into readable French without rewriting history. */
@Component
public class AuditMessageFormatter {
    private static final Map<String, String> STATUTS = Map.ofEntries(
            Map.entry("A_FAIRE", "À faire"), Map.entry("EN_COURS", "En cours"),
            Map.entry("TERMINEE", "Terminée"), Map.entry("ACTIF", "Actif"),
            Map.entry("PLANIFIE", "Planifié"), Map.entry("CLOTURE", "Clôturé"),
            Map.entry("CLOTUREE", "Clôturée"), Map.entry("ANNULEE", "Annulée"),
            Map.entry("EN_ATTENTE_VALIDATION", "En attente de validation"));
    private static final Pattern JSON = Pattern.compile("^\\s*[\\[{].*[\\]}]\\s*$", Pattern.DOTALL);

    public String format(String action, String actor, String details, String project) {
        String who = actor == null || actor.isBlank() ? "Système" : actor;
        String code = action == null ? "" : action.toUpperCase(Locale.ROOT);
        String detail = "PROJET_INTERVENANTS_MODIFIES".equals(code) ? null : readableDetail(details);
        String target = detail == null ? "" : " « " + detail + " »";
        String phrase = switch (code) {
            case "PROJET_CLOTURE" -> "a clôturé le projet";
            case "LIVRABLE_SOUMIS", "LIVRABLE_VERSION_SOUMISE" -> "a soumis un livrable";
            case "LIVRABLE_ACCEPTE" -> "a accepté un livrable";
            case "REUNION_CLOTUREE_AUTO" -> "a clôturé automatiquement la réunion";
            case "TACHE_CREEE" -> "a créé la tâche";
            case "TACHE_STATUT" -> "a modifié le statut de la tâche";
            case "PARTENAIRE_REMPLACE" -> "a changé le partenaire du volet";
            case "CHANGEMENT_PARTENAIRE" -> "a organisé le changement de partenaire du volet";
            case "CONNEXION" -> "s’est connecté(e)";
            case "PROJET_CREE" -> "a créé le projet";
            case "PROJET_INTERVENANTS_MODIFIES" -> "a mis à jour les responsables et partenaires";
            case "UPLOAD" -> "a ajouté un document";
            case "SUPPRESSION" -> "a supprimé un document";
            default -> "a effectué une action sur le projet";
        };
        String suffix = project == null || project.isBlank() ? "" : " (projet « " + project + " »)";
        return who + " " + phrase + target + suffix + ".";
    }

    public String readableDetail(String details) {
        if (details == null || details.isBlank()) return null;
        if (JSON.matcher(details).matches()) {
            var status = Pattern.compile("(?i)\\\"(?:status|statut)\\\"\\s*:\\s*\\\"([^\\\"]+)\\\"").matcher(details);
            return status.find() ? "Statut : " + readableStatus(status.group(1)) : null;
        }
        String value = details.trim();
        for (var e : STATUTS.entrySet()) value = value.replace(e.getKey(), e.getValue());
        value = value.replaceAll("[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+", "");
        value = value.replace('_', ' ').replaceAll("\\s+", " ").trim();
        return value.isBlank() || value.equalsIgnoreCase("null") ? null : value;
    }

    private String readableStatus(String raw) {
        String status = raw.toUpperCase(Locale.ROOT);
        if ("ARCHIVE".equals(status)) return "Archivé";
        return STATUTS.getOrDefault(status, status.toLowerCase(Locale.FRENCH).replace('_', ' '));
    }
}
