// src/pages/spaces/PartenaireSpace.jsx
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import AppShell from '../../components/AppShell';
import MeetingsCompactList from '../../components/MeetingsCompactList';
import MessagesVoletPanel from '../messages/MessagesVoletPanel';
import ProjectDetailPage from '../projects/ProjectDetailPage';
import { Button, Card, Badge, EmptyState, FormField, Skeleton } from '../../components/ui';
import MeetingForm from '../../components/MeetingForm';
import DashboardAnalytics from '../../components/DashboardAnalytics';
import { getWorkspaceAnalytics } from '../../utils/dashboardMetrics';
import { parseMeetingDate } from '../../utils/meetings';
import './ClientSpace.css';
import '../projects/projects.css';
import './PartenaireSpace.css';

export default function PartenaireSpace({ user, onLogout }) {
  const [activeNav, setActiveNav] = useState(() => new URLSearchParams(window.location.search).has('meetingId') ? 'reunions' : 'overview');
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [projectsError, setProjectsError] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);

  // Reunions state
  const [reunions, setReunions] = useState([]);
  const [reunionsLoading, setReunionsLoading] = useState(false);
  const [respondingMeetingId, setRespondingMeetingId] = useState(null);
  const [meetingFormOpen, setMeetingFormOpen] = useState(false);
  const [meetingSubmitting, setMeetingSubmitting] = useState(false);
  const [meetingError, setMeetingError] = useState('');
  const [meetingData, setMeetingData] = useState({ projetId: '', titre: '', description: '', dateDebut: '', dateFin: '', type: 'EN_LIGNE', lienVisio: '', lieuNom: '', lieuAdresse: '', lieuVille: '', lieuComplement: '', rappelMinutes: 60 });

  // Notifications state
  const [notifications, setNotifications] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState('');
  const [documentsRefresh, setDocumentsRefresh] = useState(0);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadProjectId, setUploadProjectId] = useState('');
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [profile, setProfile] = useState(user || {});
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileRefresh, setProfileRefresh] = useState(0);
  const [profileForm, setProfileForm] = useState({ prenom: user?.prenom || '', nom: user?.nom || '', telephone: user?.telephone || '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState({ ETAPE: true, MESSAGE: true, REUNION: true, TACHE: true, DEMANDE: true });
  const [preferencesSaving, setPreferencesSaving] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ motDePasseActuel: '', nouveauMotDePasse: '', confirmation: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [messageProjectId, setMessageProjectId] = useState('');
  const [searchValue, setSearchValue] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState('TOUS');

  const fetchPartnerProjects = useCallback(async () => {
    try {
      setLoading(true);
      setProjectsError('');
      const res = await api.get('/projects');
      if (Array.isArray(res.data)) {
        setProjects(res.data);
      }
    } catch (err) {
      setProjectsError(err.response?.data?.error || 'Impossible de charger vos projets.');
      console.error('Erreur chargement projets partenaire:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPartnerReunions = useCallback(async () => {
    try {
      setReunionsLoading(true);
      let data = [];
      try {
        const res = await api.get('/reunions');
        data = Array.isArray(res.data) ? res.data : [];
      } catch (err) {
        console.error('Erreur chargement global des réunions partenaire:', err);
      }
      if (data.length === 0) {
        try {
          const projectsResponse = await api.get('/projects');
          const partnerProjects = Array.isArray(projectsResponse.data) ? projectsResponse.data : [];
          const results = await Promise.allSettled(partnerProjects.map((project) => api.get(`/reunions/projet/${project.id}`)));
          data = results.flatMap((result) => result.status === 'fulfilled' && Array.isArray(result.value.data) ? result.value.data : []);
        } catch (err) {
          console.error('Erreur de récupération des réunions par projet partenaire:', err);
        }
      }
      const unique = [...new Map(data.map((meeting) => [String(meeting.id), meeting])).values()];
      setReunions(unique);
    } catch (err) {
      console.error('Erreur chargement réunions partenaire:', err);
    } finally {
      setReunionsLoading(false);
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      if (Array.isArray(res.data)) setNotifications(res.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchPartnerProjects();
    fetchPartnerReunions();
    fetchNotifications();

    // Polling temps réel toutes les 15 secondes
    const interval = setInterval(() => {
      fetchNotifications();
      fetchPartnerReunions();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchPartnerProjects, fetchPartnerReunions, fetchNotifications]);

  useEffect(() => {
    if (!['overview', 'documents'].includes(activeNav)) return;
    setDocumentsLoading(true);
    setDocumentsError('');
    api.get('/documents', { params: { page: 0, taille: 50, tri: 'RECENT' } })
      .then((res) => setDocuments(Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : []))
      .catch((err) => setDocumentsError(err.response?.data?.error || 'Impossible de charger les documents.'))
      .finally(() => setDocumentsLoading(false));
  }, [activeNav, documentsRefresh]);

  useEffect(() => {
    if (activeNav !== 'profil') return;
    setProfileLoading(true);
    setProfileError('');
    api.get('/auth/me').then((res) => {
      const data = res.data || {};
      setProfile(data);
      setProfileForm({ prenom: data.prenom || '', nom: data.nom || '', telephone: data.telephone || '' });
      setNotificationPreferences((current) => ({ ...current, ...(data.preferencesNotifications || {}) }));
    }).catch((error) => {
      setProfile(user || {});
      setProfileError(error.response?.data?.error || 'Impossible de charger votre profil.');
    }).finally(() => setProfileLoading(false));
  }, [activeNav, user, profileRefresh]);

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileSaving(true);
    try {
      const res = await api.patch('/auth/me', profileForm);
      setProfile(res.data || { ...profile, ...profileForm });
      setFeedback('Profil mis à jour.');
    } catch (err) { setFeedback(err.response?.data?.error || 'Impossible de mettre à jour le profil.'); }
    finally { setProfileSaving(false); }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (passwordForm.nouveauMotDePasse !== passwordForm.confirmation) {
      setFeedback('La confirmation du mot de passe ne correspond pas.');
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await api.post('/auth/me/password', passwordForm);
      if (res.data?.token) localStorage.setItem('token', res.data.token);
      setPasswordForm({ motDePasseActuel: '', nouveauMotDePasse: '', confirmation: '' });
      setFeedback('Mot de passe mis à jour.');
    } catch (err) { setFeedback(err.response?.data?.error || 'Impossible de modifier le mot de passe.'); }
    finally { setPasswordSaving(false); }
  };

  const saveNotificationPreferences = async (event) => {
    event.preventDefault();
    setPreferencesSaving(true);
    try {
      const response = await api.patch('/auth/me', { preferencesNotifications: notificationPreferences });
      const saved = response.data?.preferencesNotifications;
      if (saved) setNotificationPreferences(saved);
      setProfile((current) => ({ ...current, ...response.data }));
      setFeedback('Préférences enregistrées.');
    } catch (error) { setFeedback(error.response?.data?.error || 'Impossible d’enregistrer les préférences.'); }
    finally { setPreferencesSaving(false); }
  };

  const openMeetingForm = () => {
    const firstProject = projects.find((project) => (project.volets || []).some((volet) => volet.type === 'PARTENAIRE' && volet.statut === 'ACTIF'));
    setMeetingError('');
    setMeetingData((current) => ({ ...current, projetId: String(firstProject?.id || '') }));
    setMeetingFormOpen(true);
  };

  const createPartnerMeeting = async (event) => {
    event.preventDefault();
    const project = projects.find((item) => String(item.id) === String(meetingData.projetId));
    const volet = (project?.volets || []).find((item) => item.type === 'PARTENAIRE' && item.statut === 'ACTIF');
    if (!project || !volet) {
      setMeetingError('Sélectionnez un projet avec un volet partenaire actif.');
      return;
    }
    setMeetingSubmitting(true);
    setMeetingError('');
    try {
      await api.post('/reunions', {
        projetId: Number(project.id), voletId: Number(volet.id), voletType: 'PARTENAIRE',
        titre: meetingData.titre.trim(), description: meetingData.description.trim(),
        dateDebut: meetingData.dateDebut, dateFin: meetingData.dateFin || null,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Casablanca',
        timeZoneOffsetMinutes: new Date().getTimezoneOffset(), type: meetingData.type,
        lienVisio: meetingData.lienVisio.trim(), lieuNom: meetingData.lieuNom.trim(),
        lieuAdresse: meetingData.lieuAdresse.trim(), lieuVille: meetingData.lieuVille.trim(),
        lieuComplement: meetingData.lieuComplement.trim(), rappelMinutes: Number(meetingData.rappelMinutes) || 60,
      });
      setMeetingFormOpen(false);
      setMeetingData({ projetId: '', titre: '', description: '', dateDebut: '', dateFin: '', type: 'EN_LIGNE', lienVisio: '', lieuNom: '', lieuAdresse: '', lieuVille: '', lieuComplement: '', rappelMinutes: 60 });
      setFeedback('Réunion planifiée. Les managers du projet ont été invités.');
      await fetchPartnerReunions();
      await fetchNotifications();
    } catch (error) {
      setMeetingError(error.response?.data?.error || 'Impossible de planifier la réunion.');
    } finally {
      setMeetingSubmitting(false);
    }
  };

  const downloadDocument = async (document) => {
    try {
      const response = await api.get(`/documents/${document.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = document.nom || 'document';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) { setDocumentsError(err.response?.data?.error || 'Téléchargement impossible.'); }
  };

  const uploadDocument = async (event) => {
    event.preventDefault();
    if (!uploadFile) return;
    const project = projects.find((item) => String(item.id) === String(uploadProjectId || projects[0]?.id));
    const volet = (project?.volets || []).find((item) => item.type === 'PARTENAIRE');
    if (!project || !volet) { setDocumentsError('Aucun volet partenaire actif pour ce projet.'); return; }
    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('projetId', project.id);
    formData.append('voletId', volet.id);
    setUploadingDocument(true);
    setDocumentsError('');
    try {
      await api.post('/documents/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setUploadFile(null);
      setDocumentsRefresh((value) => value + 1);
      setFeedback('Document transmis à l’équipe CBE.');
    } catch (err) { setDocumentsError(err.response?.data?.error || 'Impossible de transmettre ce document.'); }
    finally { setUploadingDocument(false); }
  };

  const handleRespondMeeting = async (meetingId, reponse, motif = null) => {
    try {
      setRespondingMeetingId(meetingId);
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse, motif });
      await fetchPartnerReunions();
      return true;
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la réponse à l\'invitation.');
      return false;
    } finally {
      setRespondingMeetingId(null);
    }
  };

  const handleNotificationClick = async (notification) => {
    try {
      if (!notification.lu) {
        await api.patch(`/notifications/${notification.id}/lu`);
        setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, lu: true } : item));
      }
    } catch { /* les notifications restent consultables même si leur lecture ne peut pas être enregistrée */ }
    if (notification.type === 'REUNION') setActiveNav('reunions');
    if (notification.type === 'ETAPE') setActiveNav('projects');
  };

  const markAllNotificationsRead = async () => {
    try {
      await api.patch('/notifications/lu');
      setNotifications((current) => current.map((item) => ({ ...item, lu: true })));
    } catch { /* garder l'état local si l'API est indisponible */ }
  };

  const sectionTitles = { overview: "Vue d'ensemble", projects: 'Mes projets', reunions: 'Mes réunions', documents: 'Documents', messages: 'Messages', profil: 'Profil et sécurité' };
  const visibleProjects = projects.filter((project) => {
    const query = searchValue.trim().toLocaleLowerCase('fr');
    const matchesQuery = !query || `${project.nom || ''} ${project.code || ''} ${project.description || ''}`.toLocaleLowerCase('fr').includes(query);
    const status = (project.statut || '').toUpperCase();
    const matchesStatus = projectStatusFilter === 'TOUS'
      || (projectStatusFilter === 'ACTIF' && !['EN_PAUSE', 'ARCHIVE', 'CLOTURE', 'TERMINE'].includes(status))
      || (projectStatusFilter === 'EN_PAUSE' && status === 'EN_PAUSE')
      || (projectStatusFilter === 'ARCHIVE' && ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(status));
    return matchesQuery && matchesStatus;
  });
  const dashboardMetrics = getWorkspaceAnalytics(projects, 'PARTENAIRE', user?.id);
  const upcomingMeetingCount = reunions.filter((meeting) => {
    if (!meeting.dateDebut || String(meeting.statut).toUpperCase() === 'ANNULEE') return false;
    return parseMeetingDate(meeting.dateDebut, meeting.timeZone) >= new Date();
  }).length;

  return (
    <AppShell
      roleLabel="ESPACE PARTENAIRE"
      activeTab={selectedProject ? 'projects' : activeNav}
      navItems={[
        { id: 'overview', label: "Vue d'ensemble", icon: 'grid' },
        { id: 'projects', label: 'Mes projets', icon: 'folder' },
        { id: 'reunions', label: 'Mes réunions', icon: 'calendar' },
        { id: 'documents', label: 'Documents', icon: 'file' },
        { id: 'messages', label: 'Messages', icon: 'message' },
      ]}
      onNavigate={(tab) => { setSelectedProject(null); setActiveNav(tab); }}
      user={user}
      onLogout={onLogout}
      breadcrumbRoot={selectedProject ? 'Mes projets' : 'Espace Partenaire'}
      breadcrumbCurrent={selectedProject?.nom || sectionTitles[activeNav]}
      onBreadcrumbRoot={selectedProject ? () => setSelectedProject(null) : undefined}
      notifications={notifications}
      onNotificationClick={handleNotificationClick}
      onMarkAllRead={markAllNotificationsRead}
      searchValue={searchValue}
      onSearch={setSearchValue}
    >
      <main className="partner-main">
        {selectedProject ? (
          <ProjectDetailPage
            key={selectedProject.id}
            project={selectedProject}
            currentUser={user}
            embeddedInShell
            initialTab="overview"
            onBack={() => { setSelectedProject(null); fetchPartnerProjects(); }}
            onProjectUpdated={(updated) => {
              setSelectedProject(updated);
              setProjects((current) => current.map((project) => project.id === updated.id ? updated : project));
            }}
          />
        ) : (
          <>
        {/* Welcome Banner */}
        {activeNav === 'overview' && <div className="client-welcome-hero">
          <div className="partner-welcome-text">
            <h2>Bienvenue, {user?.prenom || 'Cher Partenaire'}</h2>
            <p>
              Suivez vos projets, les étapes qui demandent votre attention et vos échanges avec l’équipe CBE.
            </p>
          </div>
          <div className="client-welcome-shield">
            <Icon name="shield" size={15} />
            <span>Espace partenaire sécurisé</span>
          </div>
        </div>}

        {/* ── Navigation Tabs ────────────────────────────────── */}
        {/* ── TAB: PROJETS ───────────────────────────────────── */}
        {activeNav === 'overview' && <section className="partner-overview">
          <header className="client-page-header-row"><div><div className="client-category-tag">ESPACE PARTENAIRE</div><h1 className="client-page-title">Vue d’ensemble</h1><p className="client-page-subtitle">Vos projets, échéances et échanges au même endroit.</p></div></header>
          <DashboardAnalytics
            loading={loading}
            metrics={[
              { label: 'Vos étapes approuvées', value: `${dashboardMetrics.responsibilityProgress}%`, detail: `${dashboardMetrics.approvedResponsibleSteps.length} / ${dashboardMetrics.responsibleSteps.length} étapes dont vous êtes responsable`, tone: 'blue' },
              { label: 'Vos tâches terminées', value: dashboardMetrics.tasks.length ? `${dashboardMetrics.taskCompletionRate}%` : '—', detail: `${dashboardMetrics.completedTasks.length} / ${dashboardMetrics.tasks.length} tâches qui vous sont attribuées`, tone: 'green' },
              { label: 'Part des tâches en retard', value: dashboardMetrics.openTasks.length ? `${dashboardMetrics.overdueRate}%` : '—', detail: `${dashboardMetrics.overdueTasks.length} / ${dashboardMetrics.openTasks.length} tâches ouvertes`, tone: dashboardMetrics.overdueTasks.length ? 'red' : 'green' },
              { label: 'Taux d’acceptation', value: dashboardMetrics.acceptanceRate === null ? '—' : `${dashboardMetrics.acceptanceRate}%`, detail: `${dashboardMetrics.approvedSteps.length} / ${dashboardMetrics.decidedSteps.length} décisions · ${dashboardMetrics.revisionSteps.length} révision(s)`, tone: dashboardMetrics.acceptanceRate !== null && dashboardMetrics.acceptanceRate < 70 ? 'amber' : 'green' },
              { label: 'Étapes à traiter', value: dashboardMetrics.awaitingSteps.length, detail: 'Validations attendues de votre part', tone: dashboardMetrics.awaitingSteps.length ? 'amber' : 'green' },
              { label: 'Réunions à venir', value: upcomingMeetingCount, detail: 'Invitations non annulées à venir', tone: 'purple' },
            ]}
            trend={{ title: 'Vos étapes approuvées', subtitle: 'Six derniers mois complets', comparison: dashboardMetrics.approvalChange === null ? `${dashboardMetrics.currentMonthApprovals} étape(s) le mois dernier · base précédente insuffisante` : `${dashboardMetrics.currentMonthApprovals} le mois dernier · ${dashboardMetrics.approvalChange > 0 ? '+' : ''}${dashboardMetrics.approvalChange}% vs le mois précédent`, items: dashboardMetrics.monthlyApprovals }}
            distributions={[
              { title: 'Vos tâches par statut', subtitle: `${dashboardMetrics.tasks.length} tâche(s) attribuée(s) à vous`, items: dashboardMetrics.taskStatusCounts },
              { title: 'Projets par statut', subtitle: `${dashboardMetrics.projects.length} projet(s) avec votre volet`, items: dashboardMetrics.projectStatusCounts },
              { title: 'Tâches selon l’échéance', subtitle: `${dashboardMetrics.openTasks.length} tâche(s) ouverte(s)`, items: dashboardMetrics.deadlineBuckets },
            ]}
            priorities={{ title: 'Priorités de vos projets', subtitle: 'Retards, validations et échéances proches', items: dashboardMetrics.priorityItems, emptyLabel: 'Aucun retard, validation ou échéance dans les 7 prochains jours.' }}
            onOpenProject={(projectId) => { const project = projects.find((item) => String(item.id) === String(projectId)); if (project) setSelectedProject(project); }}
          />
          <div className="partner-overview-panels">
            <Card className="partner-overview-panel"><header><div><h2>Mes projets récents</h2><p>Accès direct à vos projets partenaires.</p></div><Button variant="ghost" onClick={() => setActiveNav('projects')}>Voir tout →</Button></header>
              {loading ? <Skeleton count={3} card/> : projectsError ? <EmptyState title="Projets indisponibles">{projectsError}</EmptyState> : visibleProjects.slice(0, 4).map((project) => <button className="partner-overview-row" type="button" key={project.id} onClick={() => setSelectedProject(project)}><span><strong>{project.nom}</strong><small>{project.code || `Projet ${project.id}`} · {project.managerNom || 'Équipe CBE'}</small></span><Badge>{project.avancement || 0}%</Badge></button>)}
              {!loading && !projectsError && projects.length === 0 && <EmptyState title="Aucun projet">Les projets qui vous sont attribués apparaîtront ici.</EmptyState>}
              {!loading && projects.length > 0 && visibleProjects.length === 0 && <EmptyState title="Aucun résultat">Modifiez votre recherche ou vos filtres.</EmptyState>}
            </Card>
            <Card className="partner-overview-panel"><header><div><h2>Réunions récentes</h2><p>Invitations et comptes rendus liés à vos projets.</p></div><Button variant="ghost" onClick={() => setActiveNav('reunions')}>Voir tout →</Button></header>
              {reunionsLoading ? <Skeleton count={3} card/> : reunions.length ? <MeetingsCompactList meetings={reunions.slice(0, 3)} loading={false} currentUserId={user?.id} onRespond={handleRespondMeeting}/> : <EmptyState title="Aucune réunion">Vos réunions apparaîtront ici.</EmptyState>}
            </Card>
          </div>
        </section>}

        {activeNav === 'projects' && (
          <section className="partner-page-section">
            <header className="client-page-header-row"><div><div className="client-category-tag">ESPACE PARTENAIRE</div><h1 className="client-page-title">Mes projets</h1><p className="client-page-subtitle">Projets qui vous sont attribués et informations de suivi.</p></div></header>
            <div className="partner-project-filters"><FormField label="Statut" htmlFor="partner-project-status"><select id="partner-project-status" className="ui-select" value={projectStatusFilter} onChange={(event) => setProjectStatusFilter(event.target.value)}><option value="TOUS">Tous les statuts</option><option value="ACTIF">En cours</option><option value="EN_PAUSE">En pause</option><option value="ARCHIVE">Terminés ou archivés</option></select></FormField><span>{visibleProjects.length} projet{visibleProjects.length === 1 ? '' : 's'}</span></div>
            {projectsError && <div className="partner-inline-error" role="alert"><span>{projectsError}</span><Button variant="secondary" size="sm" onClick={fetchPartnerProjects}>Réessayer</Button></div>}
            {loading ? (
              <div className="partner-projects-grid"><Skeleton count={4} card/></div>
            ) : visibleProjects.length > 0 ? (
              <div className="partner-projects-grid">
                {visibleProjects.map((p) => {
                  const initial = (p.nom?.[0] || 'P').toUpperCase();
                  const status = (p.statut || '').toUpperCase();
                  const statusClass = status === 'EN_PAUSE' ? 'prj-status-en-pause' : ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(status) ? 'prj-status-archive' : 'prj-status-en-cours';
                  const partnerVolet = (p.volets || []).find((v) => v.type === 'PARTENAIRE');
                  const hasPendingValidation = (partnerVolet?.etapes || []).some((e) => {
                    const st = (e.statut || '').toUpperCase();
                    if (st === 'VALIDEE' || st === 'REFUSEE') return false;
                    const r = (e.roleAutorise || '').toUpperCase();
                    const val = (e.validateur || '').toUpperCase();
                    if (r.includes('DOUBLE') || val.includes('DOUBLE')) return !e.valideParTiers;
                    return r === 'PARTENAIRE' || val.includes('PARTENAIRE');
                  });

                  return (
                    <div
                      key={p.id}
                      className="prj-card partner-project-card"
                      onClick={() => setSelectedProject(p)}
                    >
                      <div className="prj-card-header">
                        <div className="prj-card-title-group">
                        <div className="prj-card-avatar">{initial}</div>
                        <div className="prj-card-titles">
                          <span className="prj-card-code">{p.code || `PRJ-0${p.id}`}</span>
                          <h2 className="prj-card-title">{p.nom}</h2>
                          <div className="prj-card-client"><Icon name="manager" size={15}/><span>{p.managerNom || 'Manager non renseigné'}</span></div>
                        </div>
                        </div>
                        <span className={`prj-status-pill ${statusClass}`}>
                          {p.statut === 'EN_PAUSE' ? 'En pause' : (p.statut === 'ARCHIVE' || p.statut === 'CLOTURE') ? 'Archivé' : 'Actif'}
                        </span>
                      </div>

                      {hasPendingValidation && (
                        <div className="partner-project-validation">
                          <Icon name="alertCircle" size={13} />
                          <span>Validation requise sur vos étapes</span>
                        </div>
                      )}

                      <p className="partner-prj-desc">
                        {p.description || 'Prestations techniques et coordination opérationnelle.'}
                      </p>

                      <div className="prj-card-meta-grid partner-project-meta">
                        <div>
                          <span className="prj-meta-label">Échéance</span>
                          <span className="prj-meta-value">{p.dateEcheance || 'Non renseignée'}</span>
                        </div>
                        <div><span className="prj-meta-label">Avancement</span><span className="prj-meta-value">{p.avancement || 0}%</span></div>
                      </div>

                      {/* Progress bar */}
                      <div className="prj-card-progress-section">
                        <div className="prj-progress-header">
                          <span className="prj-progress-label">Étapes validées</span>
                          <strong className="prj-progress-percent">{p.avancement || 0}%</strong>
                        </div>
                        <div className="prj-progress-bar-track">
                          <div
                            className="prj-progress-bar-fill"
                            style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                          />
                        </div>
                      </div>

                      <div className="prj-card-footer">
                        <span className="partner-project-step-count">{(partnerVolet?.etapes || []).length} étape(s) de workflow</span>
                        <span className="prj-card-arrow"><Icon name="arrow" size={16}/></span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState title={projects.length ? 'Aucun résultat' : 'Aucun projet attribué'}>{projects.length ? 'Modifiez votre recherche ou vos filtres.' : 'Les projets qui vous sont attribués apparaîtront ici.'}</EmptyState>
            )}
          </section>
        )}

        {/* ── TAB: RÉUNIONS ──────────────────────────────────── */}
        {activeNav === 'reunions' && (
          <div>
            <div className="partner-section-header">
              <div>
                <h3>Mes Réunions ({reunions.length})</h3>
                <p>Planifiez une réunion dans votre volet partenaire, consultez vos convocations et répondez aux invitations.</p>
              </div>
              <Button type="button" onClick={openMeetingForm} disabled={!projects.some((project) => (project.volets || []).some((volet) => volet.type === 'PARTENAIRE' && volet.statut === 'ACTIF'))}>Planifier une réunion</Button>
            </div>

            <MeetingsCompactList meetings={reunions} loading={reunionsLoading} currentUserId={user?.id} onRespond={handleRespondMeeting} />
          </div>
        )}

        {activeNav === 'documents' && <section className="partner-page-section"><header className="partner-section-header"><div><h3>Documents partagés</h3><p>Fichiers accessibles dans le cadre de vos volets partenaires.</p></div></header>
          {documentsError && <p className="partner-inline-error" role="alert">{documentsError}<button type="button" onClick={() => setDocumentsRefresh((value) => value + 1)}>Réessayer</button></p>}
          {projects.length > 0 && <form className="partner-doc-upload" onSubmit={uploadDocument}><FormField label="Projet" htmlFor="partner-upload-project"><select id="partner-upload-project" className="ui-select" value={uploadProjectId || String(projects[0].id)} onChange={(event) => setUploadProjectId(event.target.value)}>{projects.map((project) => <option key={project.id} value={project.id}>{project.nom}</option>)}</select></FormField><FormField label="Fichier" htmlFor="partner-upload-file" className="partner-doc-file"><input id="partner-upload-file" key={documentsRefresh} type="file" required onChange={(event) => setUploadFile(event.target.files?.[0] || null)}/></FormField><Button type="submit" disabled={!uploadFile || uploadingDocument} loading={uploadingDocument}>{uploadingDocument ? 'Envoi…' : 'Transmettre un document'}</Button></form>}
          {documentsLoading ? <div className="partner-loading-box">Chargement des documents…</div> : documents.length ? <div className="partner-doc-list">{documents.map((doc) => <article key={`${doc.resourceType || 'DOC'}-${doc.id}`}><Icon name="file" size={18}/><div><strong>{doc.nom || 'Document'}</strong><span>{doc.projetNom || 'Projet'} · {doc.deposeParNom || 'Équipe CBE'} · {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('fr-FR') : 'Date non renseignée'}</span></div><button type="button" onClick={() => downloadDocument(doc)}>Télécharger</button></article>)}</div> : <div className="partner-empty-box"><h4>Aucun document disponible</h4><p>Les documents partagés par CBE apparaîtront ici.</p></div>}
        </section>}

        {activeNav === 'messages' && <section className="partner-page-section"><header className="partner-section-header"><div><h3>Messages par volet</h3><p>Échangez avec l’équipe CBE au sujet d’un projet.</p></div></header>
          {projects.length ? <><label className="partner-project-select">Projet<select value={messageProjectId || String(projects[0].id)} onChange={(event) => setMessageProjectId(event.target.value)}>{projects.map((project) => <option key={project.id} value={project.id}>{project.nom}</option>)}</select></label>{(() => { const project = projects.find((item) => String(item.id) === String(messageProjectId || projects[0].id)); const volet = (project?.volets || []).find((item) => item.type === 'PARTENAIRE'); return volet ? <MessagesVoletPanel key={`${project.id}-${volet.id}`} projetId={project.id} voletId={volet.id} currentUserId={user?.id} isParticipant title={`Discussion — ${project.nom}`} subtitle="Fil privé de votre volet partenaire"/> : <div className="partner-empty-box"><p>Le fil de discussion sera disponible dès l’activation de votre volet.</p></div>; })()}</> : <div className="partner-empty-box"><h4>Aucun projet associé</h4><p>Les discussions apparaîtront dès qu’un volet partenaire vous sera attribué.</p></div>}
        </section>}

        {activeNav === 'profil' && <section className="client-profile-page" aria-labelledby="partner-profile-title">
          <header className="client-profile-heading"><div><div className="client-category-tag">COMPTE</div><h1 className="client-page-title" id="partner-profile-title">Mon profil</h1><p>Gérez vos coordonnées, votre sécurité et vos préférences.</p></div></header>
          {profileError && <div className="client-profile-load-error" role="alert"><span>{profileError}</span><Button type="button" variant="secondary" size="sm" onClick={() => setProfileRefresh((value) => value + 1)}>Réessayer</Button></div>}
          {feedback && <p className="partner-feedback" role="status">{feedback}<button type="button" onClick={() => setFeedback('')} aria-label="Fermer">×</button></p>}
          {profileLoading ? <div className="client-profile-loading" role="status"><Skeleton count={4} card/><span>Chargement du profil…</span></div> : <div className="client-profile-layout">
            <aside className="client-profile-aside">
              <Card className="client-profile-identity client-profile-panel"><div className="client-profile-avatar">{`${profileForm.prenom?.[0] || 'P'}${profileForm.nom?.[0] || ''}`.toUpperCase()}</div><h2>{`${profileForm.prenom} ${profileForm.nom}`.trim() || 'Partenaire'}</h2><Badge className="client-profile-role-badge">Partenaire</Badge><p className="client-profile-company">{profile.raisonSociale || profile.nomEntreprise || 'Entreprise non renseignée'}</p></Card>
              <Card className="client-profile-panel"><div className="client-profile-panel-title"><Icon name="users" size={17}/><h2>Votre interlocuteur</h2></div>{projects[0]?.managerNom ? <div className="client-profile-contact"><strong>{projects[0].managerNom}</strong><span>Équipe CBE</span><small>{projects[0].nom}</small></div> : <p className="client-profile-muted">Votre interlocuteur sera indiqué dès qu’un projet vous sera attribué.</p>}</Card>
              <Card className="client-profile-panel client-profile-activity"><div className="client-profile-panel-title"><Icon name="clock" size={17}/><h2>Activité du compte</h2></div><span>Dernière connexion</span><strong>{profile.derniereConnexion ? new Date(profile.derniereConnexion).toLocaleString('fr-FR') : 'Non renseignée'}</strong></Card>
            </aside>
            <div className="client-profile-content">
              <form className="client-profile-panel client-profile-form" onSubmit={saveProfile}><div className="client-profile-section-heading"><div><h2>Informations personnelles</h2><p>Vos informations de contact et d’accès.</p></div></div><div className="client-profile-fields">
                <FormField label="Prénom" htmlFor="partner-profile-first"><input id="partner-profile-first" className="client-profile-input" required minLength={2} maxLength={50} value={profileForm.prenom} onChange={(event) => setProfileForm((current) => ({ ...current, prenom: event.target.value }))}/></FormField>
                <FormField label="Nom" htmlFor="partner-profile-last"><input id="partner-profile-last" className="client-profile-input" required minLength={2} maxLength={50} value={profileForm.nom} onChange={(event) => setProfileForm((current) => ({ ...current, nom: event.target.value }))}/></FormField>
                <FormField label="Téléphone" htmlFor="partner-profile-phone" help="Format international, par exemple +212612345678."><input id="partner-profile-phone" className="client-profile-input" type="tel" placeholder="+212612345678" pattern="(\\+[1-9][0-9]{7,14})?" value={profileForm.telephone} onChange={(event) => setProfileForm((current) => ({ ...current, telephone: event.target.value }))}/></FormField>
                <FormField label="Adresse e-mail" htmlFor="partner-profile-email"><div className="client-profile-locked-field"><Icon name="lock" size={15}/><input id="partner-profile-email" className="client-profile-input" value={profile.email || user?.email || '—'} readOnly disabled/></div></FormField>
                <FormField label="Entreprise" htmlFor="partner-profile-company"><div className="client-profile-locked-field"><Icon name="lock" size={15}/><input id="partner-profile-company" className="client-profile-input" value={profile.raisonSociale || profile.nomEntreprise || '—'} readOnly disabled/></div></FormField>
                <FormField label="Rôle" htmlFor="partner-profile-role"><div className="client-profile-locked-field"><Icon name="lock" size={15}/><input id="partner-profile-role" className="client-profile-input" value="Partenaire" readOnly disabled/></div></FormField>
              </div><div className="client-profile-form-footer"><Button type="submit" loading={profileSaving}>{profileSaving ? 'Enregistrement…' : 'Enregistrer le profil'}</Button></div></form>
              <form className="client-profile-panel client-profile-form" onSubmit={changePassword}><div className="client-profile-section-heading"><div><h2>Sécurité</h2><p>Choisissez un mot de passe distinct de celui utilisé actuellement.</p></div></div>
                <FormField label="Mot de passe actuel" htmlFor="partner-current-password"><input id="partner-current-password" className="client-profile-input" type="password" autoComplete="current-password" required value={passwordForm.motDePasseActuel} onChange={(event) => setPasswordForm((current) => ({ ...current, motDePasseActuel: event.target.value }))}/></FormField>
                <FormField label="Nouveau mot de passe" htmlFor="partner-new-password"><input id="partner-new-password" className="client-profile-input" type="password" autoComplete="new-password" minLength={8} required value={passwordForm.nouveauMotDePasse} onChange={(event) => setPasswordForm((current) => ({ ...current, nouveauMotDePasse: event.target.value }))}/></FormField>
                <FormField label="Confirmer le nouveau mot de passe" htmlFor="partner-confirm-password" error={passwordForm.confirmation && passwordForm.confirmation !== passwordForm.nouveauMotDePasse ? 'La confirmation ne correspond pas.' : ''}><input id="partner-confirm-password" className="client-profile-input" type="password" autoComplete="new-password" required value={passwordForm.confirmation} onChange={(event) => setPasswordForm((current) => ({ ...current, confirmation: event.target.value }))}/></FormField>
                <div className="client-profile-form-footer"><Button type="submit" loading={passwordSaving}>{passwordSaving ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}</Button></div>
              </form>
              <form className="client-profile-panel client-profile-form" onSubmit={saveNotificationPreferences}><div className="client-profile-section-heading"><div><h2>Préférences de notification</h2><p>Choisissez les événements pour lesquels vous souhaitez être informé.</p></div></div><div className="client-profile-preferences">{[['ETAPE', 'Étape à valider'], ['MESSAGE', 'Nouveau message'], ['REUNION', 'Invitation à une réunion'], ['TACHE', 'Tâche assignée'], ['DEMANDE', 'Réponse à une demande']].map(([key, label]) => <label className="client-profile-preference" key={key}><input type="checkbox" checked={Boolean(notificationPreferences[key])} onChange={(event) => setNotificationPreferences((current) => ({ ...current, [key]: event.target.checked }))}/><span>{label}</span></label>)}</div><div className="client-profile-form-footer"><Button type="submit" loading={preferencesSaving}>{preferencesSaving ? 'Enregistrement…' : 'Enregistrer les préférences'}</Button></div></form>
            </div>
          </div>}
        </section>}
          </>
        )}
      </main>
      {meetingFormOpen && <MeetingForm mode="partner" project={projects.find((project) => String(project.id) === String(meetingData.projetId)) || null} projects={projects.filter((project) => (project.volets || []).some((volet) => volet.type === 'PARTENAIRE' && volet.statut === 'ACTIF'))} data={meetingData} onChange={setMeetingData} onProjectChange={(projetId) => setMeetingData((current) => ({ ...current, projetId }))} onSubmit={createPartnerMeeting} onCancel={() => setMeetingFormOpen(false)} loading={meetingSubmitting} warning={meetingError} />}
    </AppShell>
  );
}
