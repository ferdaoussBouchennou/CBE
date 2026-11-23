package com.spring.backend.service;

import com.spring.backend.dto.project.ProjectResponseDto;
import com.spring.backend.dto.project.VoletDto;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
public class GlobalSearchService {
    private final ProjectService projectService;
    private final TacheRepository tasks;
    private final DemandeProjetRepository demands;
    private final DocumentRepository documents;
    private final MessageRepository messages;
    private final ReunionRepository meetings;
    private final UtilisateurRepository users;

    @Transactional(readOnly = true)
    public Map<String, Object> search(Utilisateur user, String query, Integer requestedLimit) {
        if (user == null || user.getEntreprise() == null) throw new SecurityException("Authentification requise.");
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        if (q.length() < 2) throw new IllegalArgumentException("Saisissez au moins deux caractères.");
        int limit = requestedLimit == null ? 5 : Math.max(1, Math.min(5, requestedLimit));
        boolean admin = "ADMIN".equalsIgnoreCase(user.getProfil());
        String role = user.getRole() == null ? "" : user.getRole().toUpperCase(Locale.ROOT);
        List<ProjectResponseDto> allowedProjects = projectService.getAllProjects(user);
        Set<Long> projectIds = new HashSet<>(); Set<Long> voletIds = new HashSet<>();
        boolean scopeVolets = "CLIENT".equals(role) || "PARTENAIRE".equals(role);
        for (ProjectResponseDto p : allowedProjects) {
            projectIds.add(p.getId());
            for (VoletDto v : Optional.ofNullable(p.getVolets()).orElse(List.of())) {
                if ("ACTIF".equalsIgnoreCase(v.getStatut()) && ("ENTREPRISE".equals(role)
                        || ("CLIENT".equals(role) && "CLIENT".equalsIgnoreCase(v.getType()))
                        || ("PARTENAIRE".equals(role) && "PARTENAIRE".equalsIgnoreCase(v.getType())
                        && Objects.equals(v.getPartenaireId(), user.getId())))) voletIds.add(v.getId());
            }
        }
        Map<String, List<Map<String, Object>>> result = new LinkedHashMap<>();
        result.put("projets", allowedProjects.stream().filter(p -> contains(p.getNom(), q) || contains(p.getCode(), q))
                .limit(limit).map(p -> item("projet", p.getId(), p.getNom(), p.getCode(), p.getId())).toList());
        List<Tache> taskMatches = projectIds.isEmpty() || scopeVolets && voletIds.isEmpty() ? List.of()
                : tasks.searchAccessible(projectIds, voletIds, scopeVolets, pattern(q), PageRequest.of(0, limit));
        result.put("taches", taskMatches.stream().map(t -> item("tache", t.getId(), t.getTitre(), t.getStatut(), t.getProjet().getId())).toList());
        List<DemandeProjet> demandMatches = List.of();
        if (admin) demandMatches = demands.searchByEnterprise(user.getEntreprise().getId(), pattern(q), PageRequest.of(0, limit));
        else if ("CLIENT".equals(role)) demandMatches = demands.searchByClient(user.getEntreprise().getId(), user.getId(), pattern(q), PageRequest.of(0, limit));
        else if ("MANAGER".equalsIgnoreCase(user.getProfil()) && !projectIds.isEmpty()) demandMatches = demands.searchByManagerProjects(user.getEntreprise().getId(), projectIds, pattern(q), PageRequest.of(0, limit));
        result.put("demandes", demandMatches.stream().map(d -> item("demande", d.getId(), d.getTitre(), d.getStatut(),
                d.getProjet() != null ? d.getProjet().getId() : d.getProjetCree() != null ? d.getProjetCree().getId() : null)).toList());
        List<Document> documentMatches = projectIds.isEmpty() || scopeVolets && voletIds.isEmpty() ? List.of()
                : documents.searchAccessible(projectIds, voletIds, scopeVolets, pattern(q), PageRequest.of(0, limit));
        result.put("documents", documentMatches.stream().map(d -> item("document", d.getId(), d.getNom(), d.getProjet().getNom(), d.getProjet().getId())).toList());
        List<Message> messageMatches = projectIds.isEmpty() || scopeVolets && voletIds.isEmpty() ? List.of()
                : messages.searchAccessible(projectIds, voletIds, scopeVolets, pattern(q), PageRequest.of(0, limit));
        result.put("messages", messageMatches.stream().map(m -> item("message", m.getId(), snippet(m.getContenu()), m.getProjet().getNom(), m.getProjet().getId())).toList());
        List<Reunion> meetingMatches = projectIds.isEmpty() || scopeVolets && voletIds.isEmpty() ? List.of()
                : meetings.searchAccessible(projectIds, voletIds, scopeVolets, pattern(q), PageRequest.of(0, limit));
        result.put("reunions", meetingMatches.stream().map(r -> item("reunion", r.getId(), r.getTitre(), r.getProjet().getNom(), r.getProjet().getId())).toList());
        if (admin) {
            for (String accountRole : List.of("CLIENT", "PARTENAIRE", "ENTREPRISE")) {
                String category = "ENTREPRISE".equals(accountRole) ? "managers" : "CLIENT".equals(accountRole) ? "clients" : "partenaires";
                String profil = "ENTREPRISE".equals(accountRole) ? "MANAGER" : null;
                result.put(category, users.findByEntrepriseIdAndRole(user.getEntreprise().getId(), accountRole).stream()
                        .filter(u -> profil == null || profil.equalsIgnoreCase(u.getProfil()))
                        .filter(u -> contains(u.getPrenom(), q) || contains(u.getNom(), q) || contains(u.getEmail(), q))
                        .limit(limit).map(u -> item(category.substring(0, category.length() - 1), u.getId(),
                                (u.getPrenom() + " " + u.getNom()).trim(), u.getEmail(), null)).toList());
            }
        }
        return Map.of("query", query.trim(), "limite", limit, "resultats", result);
    }

    private Map<String, Object> item(String type, Long id, String label, String sublabel, Long projectId) {
        Map<String, Object> row = new LinkedHashMap<>(); row.put("type", type); row.put("id", id);
        row.put("libelle", label); row.put("sousLibelle", sublabel); row.put("projetId", projectId); return row;
    }
    private boolean contains(String value, String query) { return value != null && value.toLowerCase(Locale.ROOT).contains(query); }
    private String pattern(String query) { return "%" + query.toLowerCase(Locale.ROOT) + "%"; }
    private String snippet(String value) { if (value == null) return ""; String clean = value.replaceAll("\\s+", " ").trim(); return clean.length() <= 110 ? clean : clean.substring(0, 107) + "…"; }
}
