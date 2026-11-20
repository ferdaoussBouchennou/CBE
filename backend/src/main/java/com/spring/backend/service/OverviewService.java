package com.spring.backend.service;

import com.spring.backend.dto.overview.OverviewProjectItem;
import com.spring.backend.dto.overview.OverviewResponse;
import com.spring.backend.dto.project.ProjectResponseDto;
import com.spring.backend.dto.reunion.ReunionResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.TacheRepository;
import com.spring.backend.repository.MessageRepository;
import com.spring.backend.repository.DocumentRepository;
import com.spring.backend.entity.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.time.LocalDate;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class OverviewService {

    private final ProjectService projectService;
    private final ClientService clientService;
    private final PartnerService partnerService;
    private final ReunionService reunionService;
    private final UtilisateurRepository utilisateurRepository;
    private final ProjetRepository projetRepository;
    private final TacheRepository tacheRepository;
    private final MessageRepository messageRepository;
    private final DocumentRepository documentRepository;

    /** Dashboard aggregations are computed on the server, after project access has been scoped. */
    @Transactional(readOnly = true)
    public Map<String, Object> getAnalytics(Utilisateur user, String fromValue, String toValue,
            List<Long> clientIds, List<Long> partnerIds, List<Long> managerIds,
            List<String> statuses, String voletType) {
        if (user == null || user.getEntreprise() == null) throw new IllegalArgumentException("Authentification requise.");
        boolean admin = "ADMIN".equalsIgnoreCase(user.getProfil());
        if (!admin && !"MANAGER".equalsIgnoreCase(user.getProfil())) throw new SecurityException("Accès réservé à l’équipe entreprise.");
        LocalDate today = LocalDate.now(java.time.ZoneId.of("Africa/Casablanca"));
        LocalDate to = toValue == null || toValue.isBlank() ? today : LocalDate.parse(toValue);
        LocalDate from = fromValue == null || fromValue.isBlank() ? to.minusDays(29) : LocalDate.parse(fromValue);
        if (from.isAfter(to)) throw new IllegalArgumentException("La période de début doit précéder la période de fin.");
        Set<Long> scopedIds = projectService.getAllProjects(user).stream().map(ProjectResponseDto::getId).collect(Collectors.toSet());
        var projects = scopedIds.stream().map(id -> projetRepository.findByIdAndEntrepriseId(id, user.getEntreprise().getId()).orElse(null))
                .filter(java.util.Objects::nonNull)
                .filter(p -> clientIds == null || clientIds.isEmpty() || clientIds.contains(p.getClient().getId()))
                .filter(p -> statuses == null || statuses.isEmpty() || statuses.stream().anyMatch(s -> s.equalsIgnoreCase(p.getStatut())))
                .filter(p -> managerIds == null || managerIds.isEmpty() || managerIds.stream().anyMatch(p::hasManager))
                .filter(p -> partnerIds == null || partnerIds.isEmpty() || p.getVolets().stream().anyMatch(v -> v.getPartenaire() != null && partnerIds.contains(v.getPartenaire().getId())))
                .toList();
        Set<Long> projectIds = projects.stream().map(Projet::getId).collect(Collectors.toSet());
        var allTasks = projectIds.stream().flatMap(id -> tacheRepository.findByProjetIdOrderByCreatedAtDesc(id).stream())
                .filter(t -> voletType == null || voletType.isBlank() || "LES_DEUX".equalsIgnoreCase(voletType) || voletType.equalsIgnoreCase(t.getVolet().getType())).toList();
        var allMessages = projectIds.stream().flatMap(id -> messageRepository.findByProjetId(id).stream())
                .filter(m -> voletType == null || voletType.isBlank() || "LES_DEUX".equalsIgnoreCase(voletType)
                        || (m.getVolet() != null && voletType.equalsIgnoreCase(m.getVolet().getType())))
                .toList();
        var allDocs = projectIds.stream().flatMap(id -> documentRepository.findByProjetIdAndSupprimeAndReunionIsNullOrderByCreatedAtDesc(id, false).stream())
                .filter(d -> voletType == null || voletType.isBlank() || "LES_DEUX".equalsIgnoreCase(voletType)
                        || (d.getVolet() != null && voletType.equalsIgnoreCase(d.getVolet().getType())))
                .toList();
        var allMeetings = reunionService.getReunionsEntreprise(user).stream().filter(r -> projectIds.contains(r.getProjetId()))
                .filter(r -> voletType == null || voletType.isBlank() || "LES_DEUX".equalsIgnoreCase(voletType)
                        || (r.getVoletType() != null && voletType.equalsIgnoreCase(r.getVoletType())))
                .toList();
        Set<Long> voletIds = projects.stream().flatMap(p -> p.getVolets().stream())
                .filter(v -> "ACTIF".equalsIgnoreCase(v.getStatut()))
                .filter(v -> voletType == null || voletType.isBlank() || "LES_DEUX".equalsIgnoreCase(voletType) || voletType.equalsIgnoreCase(v.getType()))
                .map(Volet::getId).collect(Collectors.toSet());
        LocalDateTime start = from.atStartOfDay(), end = to.plusDays(1).atStartOfDay();
        LocalDateTime now = LocalDateTime.now(java.time.ZoneId.of("Africa/Casablanca"));
        var periodTasks = allTasks.stream().filter(t -> t.getCreatedAt() != null && !t.getCreatedAt().isBefore(start) && t.getCreatedAt().isBefore(end)).toList();
        var openTasks = allTasks.stream().filter(t -> !Set.of("TERMINEE", "ANNULEE").contains(t.getStatut() == null ? "" : t.getStatut().toUpperCase(Locale.ROOT))).toList();
        long openWithDue = allTasks.stream().filter(t -> t.getDateEcheance() != null && !"TERMINEE".equalsIgnoreCase(t.getStatut()) && !"ANNULEE".equalsIgnoreCase(t.getStatut())).count();
        long overdue = allTasks.stream().filter(t -> t.getDateEcheance() != null && t.getDateEcheance().isBefore(today) && !"TERMINEE".equalsIgnoreCase(t.getStatut()) && !"ANNULEE".equalsIgnoreCase(t.getStatut())).count();
        long meetingsHeld = allMeetings.stream().filter(r -> !"ANNULEE".equalsIgnoreCase(r.getStatut()) && r.getDateDebut() != null && r.getDateFin() != null && r.getDateFin().isBefore(now) && !r.getDateDebut().isBefore(start) && r.getDateDebut().isBefore(end)).count();
        long meetingsCancelled = allMeetings.stream().filter(r -> "ANNULEE".equalsIgnoreCase(r.getStatut()) && r.getDateDebut() != null && !r.getDateDebut().isBefore(start) && r.getDateDebut().isBefore(end)).count();
        long meetingsOnline = allMeetings.stream().filter(r -> !"ANNULEE".equalsIgnoreCase(r.getStatut()) && r.getDateDebut()!=null && !r.getDateDebut().isBefore(start) && r.getDateDebut().isBefore(end) && !"PRESENTIEL".equalsIgnoreCase(r.getType())).count();
        long meetingsInPerson = allMeetings.stream().filter(r -> !"ANNULEE".equalsIgnoreCase(r.getStatut()) && r.getDateDebut()!=null && !r.getDateDebut().isBefore(start) && r.getDateDebut().isBefore(end) && "PRESENTIEL".equalsIgnoreCase(r.getType())).count();
        long activeProjects = projects.stream().filter(p -> "ACTIF".equalsIgnoreCase(p.getStatut()) || "EN_COURS".equalsIgnoreCase(p.getStatut())).count();
        long activeVolets = projects.stream().flatMap(p -> p.getVolets().stream()).filter(v -> voletIds.contains(v.getId())).count();
        Map<String, Long> statusesCount = projects.stream().collect(Collectors.groupingBy(p -> p.getStatut() == null ? "Inconnu" : p.getStatut(), LinkedHashMap::new, Collectors.counting()));
        Map<String, Long> clientCounts = projects.stream().collect(Collectors.groupingBy(p -> p.getClient() == null ? "Sans client" : java.util.Optional.ofNullable(p.getClient().getRaisonSociale()).orElse((p.getClient().getPrenom()+" "+p.getClient().getNom()).trim()), LinkedHashMap::new, Collectors.counting()));
        Map<LocalDate, Map<String, Long>> activity = new LinkedHashMap<>();
        for (LocalDate day=from; !day.isAfter(to); day=day.plusDays(1)) activity.put(day, new LinkedHashMap<>(Map.of("tasksCreated",0L,"messages",0L,"documents",0L,"meetings",0L)));
        periodTasks.stream().filter(t -> t.getCreatedAt()!=null).forEach(t -> activity.get(t.getCreatedAt().toLocalDate()).compute("tasksCreated",(k,v)->v+1));
        allMessages.stream().filter(m -> m.getCreatedAt()!=null && !m.getCreatedAt().isBefore(start) && m.getCreatedAt().isBefore(end)).forEach(m -> activity.get(m.getCreatedAt().toLocalDate()).compute("messages",(k,v)->v+1));
        allDocs.stream().filter(d -> d.getCreatedAt()!=null && !d.getCreatedAt().isBefore(start) && d.getCreatedAt().isBefore(end)).forEach(d -> activity.get(d.getCreatedAt().toLocalDate()).compute("documents",(k,v)->v+1));
        allMeetings.stream().filter(r -> r.getDateDebut()!=null && !r.getDateDebut().isBefore(start) && r.getDateDebut().isBefore(end) && !"ANNULEE".equalsIgnoreCase(r.getStatut())).forEach(r -> activity.get(r.getDateDebut().toLocalDate()).compute("meetings",(k,v)->v+1));
        Map<Long, Map<String,Object>> workload = new LinkedHashMap<>();
        projects.stream().flatMap(p -> getDistinctManagers(p).stream().map(manager -> Map.entry(p, manager))).forEach(entry -> {
            Utilisateur manager=entry.getValue(); Long managerId=manager.getId();
            Map<String,Object> row=workload.computeIfAbsent(managerId,k->{Map<String,Object> m=new LinkedHashMap<>();m.put("managerId",managerId);m.put("manager",(manager.getPrenom()+" "+manager.getNom()).trim());m.put("projects",0L);return m;});
            row.put("projects",((Long)row.get("projects"))+1);
        });
        List<Map<String,Object>> overdueTaskDetails=allTasks.stream().filter(t->t.getDateEcheance()!=null&&t.getDateEcheance().isBefore(today)&&!Set.of("TERMINEE","ANNULEE").contains(t.getStatut()==null?"":t.getStatut().toUpperCase(Locale.ROOT)))
                .map(t->{
                    Map<String,Object> m = new LinkedHashMap<>();
                    m.put("id", t.getId());
                    m.put("title", t.getTitre());
                    m.put("projectId", t.getProjet().getId());
                    m.put("project", t.getProjet().getNom());
                    m.put("voletId", t.getVolet().getId());
                    m.put("volet", t.getVolet().getType().equalsIgnoreCase("CLIENT")?"Volet client":"Volet partenaire");
                    m.put("owner", t.getResponsable()==null?"—":(t.getResponsable().getPrenom()+" "+t.getResponsable().getNom()).trim());
                    m.put("ownerEmail", t.getResponsable()==null?"":t.getResponsable().getEmail());
                    List<Utilisateur> pManagers = getDistinctManagers(t.getProjet());
                    m.put("managerEmail", pManagers.isEmpty()?"":pManagers.get(0).getEmail());
                    m.put("due", t.getDateEcheance().toString());
                    m.put("daysLate", java.time.temporal.ChronoUnit.DAYS.between(t.getDateEcheance(),today));
                    return m;
                }).toList();
        List<Map<String,Object>> openTaskDetails=openTasks.stream()
                .map(t -> Map.<String,Object>of("id",t.getId(),"title",t.getTitre(),"status",t.getStatut(),"projectId",t.getProjet().getId(),"project",t.getProjet().getNom(),"volet",t.getVolet().getType().equalsIgnoreCase("CLIENT")?"Volet client":"Volet partenaire","owner",t.getResponsable()==null?"—":(t.getResponsable().getPrenom()+" "+t.getResponsable().getNom()).trim(),"due",t.getDateEcheance()==null?"":t.getDateEcheance().toString()))
                .toList();
        var detailedProjects = projects.stream().map(p -> {
            var tasks = allTasks.stream().filter(t -> t.getProjet().getId().equals(p.getId())).toList();
            long done = tasks.stream().filter(t -> "TERMINEE".equalsIgnoreCase(t.getStatut())).count();
            long late = tasks.stream().filter(t -> t.getDateEcheance()!=null && t.getDateEcheance().isBefore(today) && !"TERMINEE".equalsIgnoreCase(t.getStatut()) && !"ANNULEE".equalsIgnoreCase(t.getStatut())).count();
            LocalDateTime last = java.util.stream.Stream.concat(allMessages.stream().filter(m -> m.getProjet().getId().equals(p.getId())).map(Message::getCreatedAt), allDocs.stream().filter(d -> d.getProjet().getId().equals(p.getId())).map(Document::getCreatedAt)).filter(java.util.Objects::nonNull).max(LocalDateTime::compareTo).orElse(p.getUpdatedAt());
            String clientName = p.getClient()==null ? "Sans client" : (p.getClient().getRaisonSociale()==null ? (p.getClient().getPrenom()+" "+p.getClient().getNom()).trim() : p.getClient().getRaisonSociale());
            return Map.of("id",p.getId(),"name",p.getNom(),"client",clientName,"managers",getDistinctManagers(p).stream().map(m->(m.getPrenom()+" "+m.getNom()).trim()).toList(),"partners",p.getVolets().stream().filter(v->"PARTENAIRE".equalsIgnoreCase(v.getType()) && "ACTIF".equalsIgnoreCase(v.getStatut()) && v.getPartenaire()!=null).map(v->v.getPartenaire().getRaisonSociale()==null?(v.getPartenaire().getPrenom()+" "+v.getPartenaire().getNom()).trim():v.getPartenaire().getRaisonSociale()).distinct().toList(),"status",p.getStatut(),"tasksDone",done,"tasksTotal",tasks.size(),"overdue",late,"lastActivity",last==null?"—":last.toString());
        }).toList();
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("from",from.toString()); result.put("to",to.toString()); result.put("projectCount",projects.size());
        result.put("activeProjects",activeProjects); result.put("activeVolets",activeVolets);
        result.put("overdueRate",openWithDue==0?null:Math.round(1000.0*overdue/openWithDue)/10.0); result.put("overdueTasks",overdue);
        // Une réunion comptée comme terminée est non annulée, son début est dans la période et sa fin prévue est passée.
        // Les retards de validation et le délai de réalisation des tâches sont omis : leurs dates de départ/fin
        // ne sont pas enregistrées de façon à permettre ces calculs.
        result.put("meetingsHeld",meetingsHeld); result.put("meetingsCancelled",meetingsCancelled);
        result.put("meetingFormats",Map.of("online",meetingsOnline,"inPerson",meetingsInPerson));
        result.put("meetingCancellationRate",meetingsHeld+meetingsCancelled==0?null:Math.round(1000.0*meetingsCancelled/(meetingsHeld+meetingsCancelled))/10.0);
        result.put("projectStatus",statusesCount); result.put("projectsByClient",clientCounts);
        result.put("activity",activity.entrySet().stream().map(e->Map.of("date",e.getKey().toString(),"tasksCreated",e.getValue().get("tasksCreated"),"messages",e.getValue().get("messages"),"documents",e.getValue().get("documents"),"meetings",e.getValue().get("meetings"))).toList());
        result.put("managerWorkload",new ArrayList<>(workload.values()));
        result.put("openTasks",openTasks.size());
        result.put("openTaskDetails",openTaskDetails);
        result.put("overdueTaskDetails",overdueTaskDetails);
        result.put("projects",detailedProjects);
        result.put("filters",Map.of("clients",projects.stream().filter(p->p.getClient()!=null).map(p->Map.of("id",p.getClient().getId(),"name",p.getClient().getRaisonSociale()==null?(p.getClient().getPrenom()+" "+p.getClient().getNom()).trim():p.getClient().getRaisonSociale())).distinct().toList(),"managers",projects.stream().flatMap(p->getDistinctManagers(p).stream()).map(m->Map.of("id",m.getId(),"name",(m.getPrenom()+" "+m.getNom()).trim())).distinct().toList(),"partners",projects.stream().flatMap(p->p.getVolets().stream()).filter(v->v.getPartenaire()!=null).map(v->Map.of("id",v.getPartenaire().getId(),"name",v.getPartenaire().getRaisonSociale()==null?(v.getPartenaire().getPrenom()+" "+v.getPartenaire().getNom()).trim():v.getPartenaire().getRaisonSociale())).distinct().toList()));
        return result;
    }

    private List<Utilisateur> getDistinctManagers(Projet project) {
        Map<Long, Utilisateur> distinct = new LinkedHashMap<>();
        project.getManagers().stream().filter(manager -> manager != null && manager.getId() != null)
                .forEach(manager -> distinct.putIfAbsent(manager.getId(), manager));
        Utilisateur legacyManager = project.getManager();
        if (legacyManager != null && legacyManager.getId() != null
                && "MANAGER".equalsIgnoreCase(legacyManager.getProfil())) {
            distinct.putIfAbsent(legacyManager.getId(), legacyManager);
        }
        return new ArrayList<>(distinct.values());
    }

    @Transactional(readOnly = true)
    public OverviewResponse getOverview(Utilisateur user) {
        if (user == null || user.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }

        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getProfil());
        boolean isManager = "MANAGER".equalsIgnoreCase(user.getProfil());

        List<ProjectResponseDto> projects = projectService.getAllProjects(user);
        List<?> clients = clientService.getAllClients(user, false);
        List<?> partners = partnerService.getAllPartners(user, null, null, false);
        List<ReunionResponse> reunions = reunionService.getReunionsEntreprise(user);

        LocalDateTime now = LocalDateTime.now();
        List<ReunionResponse> upcoming = reunions.stream()
                .filter(r -> r.getDateDebut() != null
                        && !"ANNULEE".equalsIgnoreCase(r.getStatut())
                        && !r.getDateDebut().isBefore(now))
                .sorted(Comparator.comparing(ReunionResponse::getDateDebut))
                .toList();

        long enCours = projects.stream()
                .filter(p -> {
                    String s = p.getStatut() != null ? p.getStatut().toUpperCase(Locale.ROOT) : "";
                    return s.contains("ACTIF") || s.contains("COURS");
                })
                .count();

        List<String> alertes = new ArrayList<>();
        if (isManager && projects.isEmpty()) {
            alertes.add("Aucun projet ne vous est encore assigné.");
        }
        long aValider = projects.stream()
                .mapToLong(p -> p.getSujetsEnAttente() != null ? p.getSujetsEnAttente() : 0)
                .sum();
        if (aValider > 0) {
            alertes.add(aValider + " étape(s) en attente de validation.");
        }
        long soon = upcoming.stream()
                .filter(r -> r.getDateDebut() != null && r.getDateDebut().isBefore(now.plusHours(48)))
                .count();
        if (soon > 0) {
            alertes.add(soon + " réunion(s) dans les 48 prochaines heures.");
        }

        Long nbManagers = null;
        Long nbInvitations = null;
        if (isAdmin) {
            var managers = utilisateurRepository.findByEntrepriseIdAndProfilOrderByCreatedAtDesc(
                    user.getEntreprise().getId(), "MANAGER");
            nbManagers = (long) managers.size();
            nbInvitations = managers.stream().filter(m -> Boolean.TRUE.equals(m.getMustChangePassword())).count();
            if (nbInvitations > 0) {
                alertes.add(nbInvitations + " manager(s) n'ont pas encore activé leur compte.");
            }
            if (projects.isEmpty()) {
                alertes.add("Aucun projet n'a encore été créé pour l'entreprise.");
            }
        }

        List<OverviewProjectItem> recents = projects.stream()
                .limit(5)
                .map(p -> OverviewProjectItem.builder()
                        .id(p.getId())
                        .nom(p.getNom())
                        .code(p.getCode())
                        .statut(p.getStatut())
                        .clientNom(p.getClientNom())
                        .build())
                .toList();

        return OverviewResponse.builder()
                .profil(user.getProfil())
                .nbProjets(projects.size())
                .nbProjetsEnCours(enCours)
                .nbClients(clients.size())
                .nbPartenaires(partners.size())
                .nbReunionsAVenir(upcoming.size())
                .nbManagers(nbManagers)
                .nbInvitationsEnAttente(nbInvitations)
                .projetsRecents(recents)
                .prochainesReunions(upcoming.stream().limit(5).toList())
                .alertes(alertes)
                .build();
    }
}
