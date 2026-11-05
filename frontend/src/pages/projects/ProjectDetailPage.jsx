// src/pages/projects/ProjectDetailPage.jsx
import { useState, useEffect, useMemo, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './ProjectDetail.css';

function projectStatusLabel(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'EN_PAUSE') return 'En pause';
  if (s === 'ARCHIVE' || s === 'CLOTURE' || s === 'TERMINE') return 'Archivé';
  return 'Actif';
}

function sujetStatusMeta(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'EN_ATTENTE_VALIDATION') return { label: 'En attente de validation', cls: 'attente' };
  if (s === 'VALIDEE' || s === 'APPROUVE') return { label: 'Approuvé', cls: 'approuve' };
  if (s === 'EN_REVISION') return { label: 'En révision', cls: 'revision' };
  return { label: 'En cours', cls: 'encours' };
}

function formatFilDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function ProjectDetailPage({
  project: initialProject,
  projectId: propProjectId,
  onBack,
  onProjectUpdated,
  currentUser
}) {
  const canSeeProjectHistory = ['ADMIN', 'MANAGER'].includes(
    (currentUser?.profil || '').toUpperCase()
  );
  const [project, setProject] = useState(initialProject || null);
  const [loading, setLoading] = useState(!initialProject);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'volet-client' | 'volet-{id}' | 'tasks' | 'meetings' | 'documents' | 'history'
  const isClient = currentUser?.role?.toUpperCase() === 'CLIENT';
  const isEntreprise = currentUser?.role?.toUpperCase() === 'ENTREPRISE';
  const isPartenaire = currentUser?.role?.toUpperCase() === 'PARTENAIRE';

  // Modals state
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [selectedStepForDecision, setSelectedStepForDecision] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROUVER');
  const [decisionComment, setDecisionComment] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [selectedSujetId, setSelectedSujetId] = useState(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [isSujetModalOpen, setIsSujetModalOpen] = useState(false);
  const [newSujetNom, setNewSujetNom] = useState('');
  const [newSujetRole, setNewSujetRole] = useState('CLIENT');
  const [isSubmittingSujet, setIsSubmittingSujet] = useState(false);
  const [isUpdatingProjectStatus, setIsUpdatingProjectStatus] = useState(false);

  // New task form state
  const [newTaskData, setNewTaskData] = useState({
    titre: '',
    description: '',
    priorite: 'NORMALE',
    dateEcheance: ''
  });
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);

  // Meetings state
  const [meetings, setMeetings] = useState([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [newMeetingData, setNewMeetingData] = useState({
    titre: '',
    description: '',
    dateDebut: '',
    dateFin: '',
    lienVisio: '',
    type: 'CONFERENCE'
  });
  const [isSubmittingMeeting, setIsSubmittingMeeting] = useState(false);

  // Documents state
  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [selectedDocFile, setSelectedDocFile] = useState(null);
  const [docVoletId, setDocVoletId] = useState('');
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // History state
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const effectiveProjectId = initialProject?.id || propProjectId;

  // Fetch full project data from backend
  const fetchProjectDetails = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoading(true);
      const res = await api.get(`/projects/${effectiveProjectId}`);
      if (res.data) {
        setProject(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement détails du projet:', err);
      if (!initialProject) { setError(err.response?.data?.error || 'Impossible de charger les détails du projet.'); }
    } finally {
      setLoading(false);
    }
  }, [effectiveProjectId]);

  useEffect(() => {
    fetchProjectDetails();
  }, [fetchProjectDetails]);

  const fetchMeetings = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingMeetings(true);
      const res = await api.get(`/reunions/projet/${effectiveProjectId}`);
      setMeetings(res.data || []);
    } catch (err) {
      console.error('Erreur chargement réunions:', err);
    } finally {
      setLoadingMeetings(false);
    }
  }, [effectiveProjectId]);

  const fetchDocuments = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingDocuments(true);
      const res = await api.get(`/documents/projet/${effectiveProjectId}`);
      setDocuments(res.data || []);
    } catch (err) {
      console.error('Erreur chargement documents:', err);
    } finally {
      setLoadingDocuments(false);
    }
  }, [effectiveProjectId]);

  const fetchHistory = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingHistory(true);
      const res = await api.get(`/historique/projet/${effectiveProjectId}`);
      setHistoryList(res.data || []);
    } catch (err) {
      console.error('Erreur chargement historique:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [effectiveProjectId]);

  useEffect(() => {
    if (activeTab === 'meetings') fetchMeetings();
    if (activeTab === 'documents') fetchDocuments();
    if (activeTab === 'history') fetchHistory();
  }, [activeTab, fetchMeetings, fetchDocuments, fetchHistory]);

  const handleCreateMeeting = async (e) => {
    e.preventDefault();
    if (!newMeetingData.titre.trim() || !newMeetingData.dateDebut) return;
    try {
      setIsSubmittingMeeting(true);
      await api.post('/reunions', {
        projetId: Number(effectiveProjectId),
        titre: newMeetingData.titre.trim(),
        description: newMeetingData.description.trim(),
        dateDebut: newMeetingData.dateDebut,
        dateFin: newMeetingData.dateFin || null,
        lienVisio: newMeetingData.lienVisio.trim(),
        type: newMeetingData.type
      });
      setIsMeetingModalOpen(false);
      setNewMeetingData({
        titre: '',
        description: '',
        dateDebut: '',
        dateFin: '',
        lienVisio: '',
        type: 'CONFERENCE'
      });
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la création de la réunion.');
    } finally {
      setIsSubmittingMeeting(false);
    }
  };

  const handleRespondMeeting = async (meetingId, reponse) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse });
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la réponse.');
    }
  };

  const handleDeleteMeeting = async (meetingId) => {
    if (!window.confirm('Voulez-vous annuler cette réunion ?')) return;
    try {
      await api.delete(`/reunions/${meetingId}`);
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de l’annulation.');
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!selectedDocFile) return;
    try {
      setIsUploadingDoc(true);
      const form = new FormData();
      form.append('file', selectedDocFile);
      form.append('projetId', effectiveProjectId);
      if (docVoletId) form.append('voletId', docVoletId);
      if (selectedSujetId) form.append('sujetId', selectedSujetId);
      await api.post('/documents/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setIsDocModalOpen(false);
      setSelectedDocFile(null);
      fetchDocuments();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors du dépôt du document.');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.nom);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Erreur lors du téléchargement.');
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!window.confirm('Voulez-vous supprimer ce document ?')) return;
    try {
      await api.delete(`/documents/${docId}`);
      fetchDocuments();
    } catch (err) {
      alert('Erreur lors de la suppression.');
    }
  };

  // Volets extraction
  const voletClient = useMemo(() => {
    if (!project?.volets) return null;
    return project.volets.find((v) => v.type === 'CLIENT') || project.volets[0] || null;
  }, [project]);

  const voletsPartenaire = useMemo(() => {
    if (!project?.volets) return [];
    return project.volets.filter((v) => v.type === 'PARTENAIRE');
  }, [project]);

  // Current active volet based on tab
  const activeVolet = useMemo(() => {
    if (activeTab === 'volet-client') return voletClient;
    if (activeTab.startsWith('volet-partenaire-')) {
      const pId = parseInt(activeTab.replace('volet-partenaire-', ''), 10);
      return voletsPartenaire.find((v) => v.id === pId) || voletsPartenaire[0];
    }
    return voletClient;
  }, [activeTab, voletClient, voletsPartenaire]);

  // Toggle task status
  const handleToggleTask = async (task) => {
    const newStatus = task.statut === 'TERMINEE' ? 'EN_COURS' : 'TERMINEE';
    try {
      await api.patch(`/projects/tasks/${task.id}/status`, { statut: newStatus });
      await fetchProjectDetails();
    } catch (err) {
      console.error('Erreur mise à jour de la tâche:', err);
    }
  };

  // Submit new task
  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!newTaskData.titre.trim() || !activeVolet) return;

    try {
      setIsSubmittingTask(true);
      await api.post(`/projects/${project.id}/volets/${activeVolet.id}/tasks`, {
        titre: newTaskData.titre.trim(),
        description: newTaskData.description.trim(),
        priorite: newTaskData.priorite,
        dateEcheance: newTaskData.dateEcheance || null
      });
      setNewTaskData({
        titre: '',
        description: '',
        priorite: 'NORMALE',
        dateEcheance: ''
      });
      setIsTaskModalOpen(false);
      await fetchProjectDetails();
    } catch (err) {
      console.error('Erreur création de la tâche:', err);
      alert('Erreur lors de la création de la tâche.');
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleOpenDecision = (step, action) => {
    setSelectedStepForDecision(step);
    setDecisionAction(action);
    setDecisionComment('');
    setIsDecisionModalOpen(true);
  };

  const handleSubmitDecision = async () => {
    if (!selectedStepForDecision) return;
    if (decisionAction === 'ROUVRIR' && !decisionComment.trim()) {
      alert('Un motif est obligatoire pour rouvrir un sujet validé.');
      return;
    }
    try {
      setIsSubmittingDecision(true);
      await api.patch(`/projects/steps/${selectedStepForDecision.id}/decision`, {
        action: decisionAction,
        commentaire: decisionComment.trim()
      });
      setIsDecisionModalOpen(false);
      setSelectedStepForDecision(null);
      await fetchProjectDetails();
    } catch (err) {
      console.error('Erreur action sujet:', err);
      alert(err.response?.data?.error || 'Erreur lors de l’action sur le sujet.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  const handleSendMessage = async (sujetIdArg) => {
    const sujetId = sujetIdArg || selectedSujetId;
    if (!sujetId || !messageDraft.trim()) return;
    try {
      await api.patch(`/projects/steps/${sujetId}/decision`, {
        action: 'MESSAGE',
        commentaire: messageDraft.trim()
      });
      setMessageDraft('');
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible d’envoyer le message.');
    }
  };

  const handleCreateSujet = async (e) => {
    e.preventDefault();
    if (!newSujetNom.trim() || !activeVolet) return;
    try {
      setIsSubmittingSujet(true);
      const created = await api.post(`/projects/${project.id}/volets/${activeVolet.id}/sujets`, {
        nom: newSujetNom.trim(),
        roleAutorise: newSujetRole
      });
      setIsSujetModalOpen(false);
      setNewSujetNom('');
      setSelectedSujetId(created.data?.id || null);
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de créer le sujet.');
    } finally {
      setIsSubmittingSujet(false);
    }
  };

  const handleProjectStatusChange = async (statut) => {
    try {
      setIsUpdatingProjectStatus(true);
      const res = await api.patch(`/projects/${project.id}/status`, { statut });
      setProject(res.data);
      if (onProjectUpdated) onProjectUpdated(res.data);
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de changer le statut du projet.');
    } finally {
      setIsUpdatingProjectStatus(false);
    }
  };

  // Helper stats for active volet
  const voletTasks = activeVolet?.taches || [];
  const completedVoletTasks = voletTasks.filter((t) => t.statut === 'TERMINEE').length;
  const totalVoletTasks = voletTasks.length;

  const voletSteps = activeVolet?.etapes || [];
  const totalSteps = voletSteps.length;
  const approvedSujets = voletSteps.filter((s) => ['VALIDEE', 'APPROUVE'].includes((s.statut || '').toUpperCase())).length;
  const waitingSujets = voletSteps.filter((s) => (s.statut || '').toUpperCase() === 'EN_ATTENTE_VALIDATION').length;
  const selectedSujet = voletSteps.find((s) => s.id === selectedSujetId) || voletSteps[0] || null;
  const selectedFil = selectedSujet?.evenements || [];
  const selectedStatut = (selectedSujet?.statut || '').toUpperCase();
  const selectedIsClosed = selectedStatut === 'VALIDEE' || selectedStatut === 'APPROUVE';

  const voletProgress = totalSteps > 0
    ? Math.round((approvedSujets / totalSteps) * 100)
    : 0;

  if (loading && !project) {
    return (
      <div className="prj-detail-page">
        <div style={{ textAlign: 'center', padding: '80px 20px', color: '#64748b' }}>
          <div style={{ fontSize: '18px', fontWeight: 600 }}>Chargement du projet...</div>
        </div>
      </div>
    );
  }

  if ((error && !project) || (!loading && !project)) {
    return (
      <div className="prj-detail-page">
        <button type="button" className="prj-detail-back-btn" onClick={onBack}>
          <Icon name="arrow" size={14} style={{ transform: 'rotate(180deg)' }} />
          <span>Retour aux projets</span>
        </button>
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#dc2626' }}>
          <h3>{error || 'Projet introuvable.'}</h3>
        </div>
      </div>
    );
  }

  const initialLetter = (project.nom?.[0] || 'P').toUpperCase();
  const clientName = project.clientNom || project.clientEntreprise || 'Client CBE';
  const managerName = project.managerNom || 'Sarah Amrani';

  return (
    <div className="prj-detail-page">
      {/* ── Breadcrumb ──────────────────────────────────────────── */}
      <div className="prj-detail-breadcrumb">
        <button type="button" className="prj-detail-back-btn" onClick={onBack}>
          Entreprise
        </button>
        <span className="crumb-sep">›</span>
        <span className="crumb-current">Détail du projet</span>
      </div>

      {/* ── Project Header Card ────────────────────────────────── */}
      <div className="prj-detail-header-card">
        <div className="prj-detail-header-left">
          <div className="prj-detail-avatar">{initialLetter}</div>
          <div>
            <div className="prj-detail-code-row">
              <span>{project.code || `PRJ-0${project.id}`}</span>
              <span style={{ color: '#cbd5e1' }}>·</span>
              <span className="prj-status-badge-header">{projectStatusLabel(project.statut)}</span>
              {isEntreprise && (
                <select
                  className="prj-status-select"
                  value={['EN_PAUSE', 'ARCHIVE'].includes((project.statut || '').toUpperCase()) ? project.statut.toUpperCase() : 'ACTIF'}
                  disabled={isUpdatingProjectStatus}
                  onChange={(e) => handleProjectStatusChange(e.target.value)}
                >
                  <option value="ACTIF">Actif</option>
                  <option value="EN_PAUSE">En pause</option>
                  <option value="ARCHIVE">Archivé</option>
                </select>
              )}
            </div>
            <h1 className="prj-detail-title">{project.nom}</h1>
            <p className="prj-detail-subtitle">
              {clientName} · Piloté par {managerName}
            </p>
          </div>
        </div>

        <div className="prj-detail-header-actions">
          
          {isClient ? (
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => {
                setActiveTab('meetings');
                setIsMeetingModalOpen(true);
              }}
            >
              <Icon name="calendar" size={15} />
              <span>Planifier un échange</span>
            </button>
          ) : (
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => setIsTaskModalOpen(true)}
            >
              <Icon name="plus" size={15} />
              <span>Nouvelle action</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Navigation Tabs ────────────────────────────────────── */}
      <nav className="prj-detail-nav-tabs">
        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Vue d'ensemble
        </button>

        {/* Volet Client - Masqué aux partenaires pour respecter le cloisonnement (RG-06) */}
        {currentUser?.role !== 'PARTENAIRE' && (
          <button
            type="button"
            className={`prj-detail-tab-btn ${activeTab === 'volet-client' ? 'active' : ''}`}
            onClick={() => setActiveTab('volet-client')}
          >
            Volet client {activeTab === 'volet-client' && '(actif)'}
          </button>
        )}

        {/* Volet Partenaire - Écrit explicitement "Volet Partenaire" ou "Votre Volet Partenaire" */}
        {voletsPartenaire.length > 0 ? (
          voletsPartenaire.map((vp) => (
            <button
              key={vp.id}
              type="button"
              className={`prj-detail-tab-btn ${activeTab === `volet-partenaire-${vp.id}` ? 'active' : ''}`}
              onClick={() => setActiveTab(`volet-partenaire-${vp.id}`)}
            >
              {currentUser?.role === 'PARTENAIRE' ? 'Votre Volet Partenaire' : 'Volet Partenaire'}
            </button>
          ))
        ) : (
          currentUser?.role !== 'CLIENT' && (
            <button
              type="button"
              className={`prj-detail-tab-btn ${activeTab === 'volet-partenaire' ? 'active' : ''}`}
              onClick={() => setActiveTab('volet-partenaire')}
            >
              Volet Partenaire
            </button>
          )
        )}

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          Tâches ({project.tachesCount || totalVoletTasks})
        </button>

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'meetings' ? 'active' : ''}`}
          onClick={() => setActiveTab('meetings')}
        >
          Réunions
        </button>

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
          onClick={() => setActiveTab('documents')}
        >
          Documents
        </button>

        {canSeeProjectHistory && (
          <button
            type="button"
            className={`prj-detail-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            Historique
          </button>
        )}
      </nav>

      {/* ── Tab: VOLET CLIENT & VOLET PARTENAIRE ───────────────── */}
      {(activeTab === 'volet-client' || activeTab.startsWith('volet-partenaire')) && activeVolet && (
        <>
          {/* Volet Hero Card */}
          <div className={`prj-volet-hero-card ${activeVolet.type === 'PARTENAIRE' ? 'partner-volet' : ''}`}>
            <div className="prj-volet-hero-left">
              <div className={`prj-volet-hero-icon ${activeVolet.type === 'PARTENAIRE' ? 'partner-icon' : ''}`}>
                <Icon name={activeVolet.type === 'CLIENT' ? 'building' : 'partner'} size={22} />
              </div>
              <div>
                <div className="prj-volet-hero-tag">
                  {activeVolet.type === 'CLIENT'
                    ? 'VOLET CLIENT'
                    : 'VOLET PARTENAIRE · ACCÈS ISOLÉ'}
                </div>
                <h2 className="prj-volet-hero-title">
                  {activeVolet.type === 'CLIENT'
                    ? clientName
                    : (activeVolet.partenaireNom || 'Volet Partenaire')}
                </h2>
                <p className="prj-volet-hero-desc">
                  {activeVolet.type === 'CLIENT'
                    ? (project.description || 'Suivi des démarches administratives, autorisations et conformité locale')
                    : (activeVolet.description || `Espace visible uniquement par ce partenaire et l'équipe entreprise.`)}
                </p>
              </div>
            </div>

            <div className="prj-volet-hero-right">
              <div className="prj-volet-progression-box">
                <div className="prj-volet-progression-percent">{voletProgress}%</div>
                <div className="prj-volet-progression-label">Progression</div>
              </div>

              <button
                type="button"
                className="prj-btn-outline"
                style={{ fontSize: '12px', padding: '6px 12px' }}
                onClick={() => setIsTaskModalOpen(true)}
              >
                ⚙ Configurer
              </button>
            </div>
          </div>

          {/* 3 KPI Cards */}
          <div className="prj-volet-stats-grid">
            <div className="prj-volet-kpi-card">
              <div className="prj-volet-kpi-icon">
                <Icon name="check" size={18} />
              </div>
              <div>
                <div className="prj-volet-kpi-value">
                  {completedVoletTasks} / {totalVoletTasks}
                </div>
                <div className="prj-volet-kpi-label">Tâches terminées</div>
              </div>
            </div>

            <div className="prj-volet-kpi-card">
              <div className="prj-volet-kpi-icon">
                <Icon name="folder" size={18} />
              </div>
              <div>
                <div className="prj-volet-kpi-value">
                  {waitingSujets} / {totalSteps || 0}
                </div>
                <div className="prj-volet-kpi-label">Sujets à valider</div>
              </div>
            </div>

            <div className="prj-volet-kpi-card">
              <div className="prj-volet-kpi-icon">
                <Icon name="file" size={18} />
              </div>
              <div>
                <div className="prj-volet-kpi-value">{activeVolet.documentCount || 0}</div>
                <div className="prj-volet-kpi-label">Documents rattachés</div>
              </div>
            </div>
          </div>

          <div className="prj-volet-content-grid prj-sujets-layout">
            <div className="prj-detail-box">
              <div className="prj-detail-box-header">
                <h3 className="prj-detail-box-title">Sujets d'échange</h3>
                {isEntreprise && (
                  <button
                    type="button"
                    className="prj-btn-text-action"
                    onClick={() => {
                      setNewSujetRole(activeVolet.type === 'PARTENAIRE' ? 'PARTENAIRE' : 'CLIENT');
                      setIsSujetModalOpen(true);
                    }}
                  >
                    <Icon name="plus" size={13} />
                    <span>Nouveau sujet</span>
                  </button>
                )}
              </div>
              <div className="prj-sujets-list">
                {voletSteps.length > 0 ? (
                  voletSteps.map((step) => {
                    const meta = sujetStatusMeta(step.statut);
                    const isActive = (selectedSujet?.id || selectedSujetId) === step.id;
                    return (
                      <button
                        type="button"
                        key={step.id}
                        className={`prj-sujet-item ${isActive ? 'active' : ''}`}
                        onClick={() => setSelectedSujetId(step.id)}
                      >
                        <span className="prj-sujet-item-title">{step.nom}</span>
                        <span className={`prj-sujet-status ${meta.cls}`}>{meta.label}</span>
                      </button>
                    );
                  })
                ) : (
                  <div className="prj-empty-list">Aucun sujet d'échange sur ce volet.</div>
                )}
              </div>
            </div>

            <div className="prj-detail-box">
              <div className="prj-detail-box-header">
                <h3 className="prj-detail-box-title">
                  {selectedSujet ? selectedSujet.nom : 'Fil d’actualité'}
                </h3>
                {selectedSujet && (
                  <span className={`prj-sujet-status ${sujetStatusMeta(selectedSujet.statut).cls}`}>
                    {sujetStatusMeta(selectedSujet.statut).label}
                  </span>
                )}
              </div>

              {selectedSujet ? (
                <>
                  <div className="prj-fil">
                    {selectedFil.length > 0 ? (
                      selectedFil.map((ev) => (
                        <div key={ev.id} className={`prj-fil-item ${ev.type === 'MESSAGE' ? 'msg' : 'action'}`}>
                          <div className="prj-fil-meta">
                            <strong>{ev.auteurNom || 'Utilisateur'}</strong>
                            <span>{ev.auteurRole === 'CLIENT' ? 'Client' : ev.auteurRole === 'PARTENAIRE' ? 'Partenaire' : 'Entreprise'}</span>
                            <span>{formatFilDate(ev.createdAt)}</span>
                          </div>
                          <div className="prj-fil-body">
                            {ev.type === 'SUJET_CREE' && 'a ouvert ce sujet.'}
                            {ev.type === 'SOUMIS_VALIDATION' && 'a soumis ce sujet à validation.'}
                            {ev.type === 'VALIDE' && 'a approuvé ce sujet.'}
                            {ev.type === 'REOUVERTURE' && 'a demandé une révision.'}
                            {ev.type === 'DOCUMENT_DEPOSE' && (ev.contenu || 'a déposé un document.')}
                            {ev.type === 'MESSAGE' && (ev.contenu || '')}
                            {ev.type !== 'MESSAGE' && ev.contenu && ev.type !== 'DOCUMENT_DEPOSE' && (
                              <p className="prj-fil-motif">{ev.contenu}</p>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="prj-empty-list">Le fil de ce sujet est encore vide.</div>
                    )}
                  </div>

                  <div className="prj-sujet-actions">
                    {selectedIsClosed ? (
                      <button
                        type="button"
                        className="prj-btn-step-reject"
                        onClick={() => handleOpenDecision(selectedSujet, 'ROUVRIR')}
                      >
                        Demander une révision
                      </button>
                    ) : (
                      <>
                        {isEntreprise && selectedStatut !== 'EN_ATTENTE_VALIDATION' && (
                          <button
                            type="button"
                            className="prj-btn-outline"
                            onClick={() => handleOpenDecision(selectedSujet, 'SOUMETTRE_VALIDATION')}
                          >
                            Soumettre à validation
                          </button>
                        )}
                        {(isEntreprise
                          || (isClient && (selectedSujet.roleAutorise || '').toUpperCase() === 'CLIENT')
                          || (isPartenaire && (selectedSujet.roleAutorise || '').toUpperCase() === 'PARTENAIRE')) && (
                          <button
                            type="button"
                            className="prj-btn-step-validate"
                            onClick={() => handleOpenDecision(selectedSujet, 'APPROUVER')}
                          >
                            <Icon name="check" size={12} />
                            <span>Approuver</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {!selectedIsClosed && (
                    <div className="prj-fil-composer">
                      <textarea
                        rows={2}
                        placeholder="Écrire un message dans ce sujet…"
                        value={messageDraft}
                        onChange={(e) => {
                          setSelectedSujetId(selectedSujet.id);
                          setMessageDraft(e.target.value);
                        }}
                      />
                      <button type="button" className="prj-btn-primary-action" onClick={() => handleSendMessage(selectedSujet.id)}>
                        Envoyer
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="prj-empty-list">Sélectionnez un sujet pour voir le fil d'échange.</div>
              )}
            </div>
          </div>

          
        </>
      )}

      {/* ── Tab: OVERVIEW (Vue d'ensemble) ─────────────────────── */}
      {activeTab === 'overview' && (() => {
        // Compute global progress across all volets
        const allSteps = (project.volets || []).flatMap(v => v.etapes || []);
        const validatedSteps = allSteps.filter(s => ['VALIDEE', 'APPROUVE'].includes((s.statut || '').toUpperCase())).length;
        const globalProgress = allSteps.length > 0
          ? Math.round((validatedSteps / allSteps.length) * 100)
          : (project.avancement || 0);

        const clientVoletForOverview = (project.volets || []).find(v => v.type === 'CLIENT') || (project.volets || [])[0];
        const clientSteps = clientVoletForOverview?.etapes || [];
        const nextStep = clientSteps.find(s => (s.statut || '').toUpperCase() === 'EN_ATTENTE_VALIDATION')
          || clientSteps.find(s => (s.statut || '').toUpperCase() === 'EN_REVISION')
          || clientSteps.find(s => (s.statut || '').toUpperCase() === 'EN_COURS');
        const nextDeadlineDate = project.dateEcheance;

        // Format date helper
        const fmtDate = (dateStr) => {
          if (!dateStr) return null;
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return dateStr;
          return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        };
        const fmtDayMonth = (dateStr) => {
          if (!dateStr) return { day: '--', month: '---' };
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return { day: '--', month: '---' };
          return {
            day: d.getDate(),
            month: d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase()
          };
        };
        const { day: dDay, month: dMonth } = fmtDayMonth(nextDeadlineDate);

        // Volet progress per volet
        const getVoletProgress = (v) => {
          const steps = v.etapes || [];
          if (!steps.length) return 0;
          return Math.round((steps.filter(s => s.statut === 'VALIDEE').length / steps.length) * 100);
        };

        // Circumference for SVG circle
        const radius = 54;
        const circumference = 2 * Math.PI * radius;
        const strokeDashoffset = circumference - (globalProgress / 100) * circumference;

        return (
          <div className="ov-wrapper">
            {/* ── Row 1: 3 columns ── */}
            <div className="ov-top-row">

              {/* Card 1: Circular Progress */}
              <div className="ov-card ov-card-progress">
                <svg className="ov-progress-svg" viewBox="0 0 130 130">
                  <circle
                    cx="65" cy="65" r={radius}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="10"
                  />
                  <circle
                    cx="65" cy="65" r={radius}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    transform="rotate(-90 65 65)"
                    style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                  />
                </svg>
                <div className="ov-progress-center">
                  <div className="ov-progress-pct">{globalProgress}%</div>
                  <div className="ov-progress-lbl">Avancement global</div>
                </div>
              </div>

              {/* Card 2: Project info table */}
              <div className="ov-card">
                <div className="ov-card-title">Informations</div>
                <table className="ov-info-table">
                  <tbody>
                    <tr>
                      <td className="ov-info-label">Client</td>
                      <td className="ov-info-value">{clientName}</td>
                    </tr>
                    <tr>
                      <td className="ov-info-label">Manager</td>
                      <td className="ov-info-value">{managerName}</td>
                    </tr>
                    <tr>
                      <td className="ov-info-label">Début</td>
                      <td className="ov-info-value">{fmtDate(project.dateDebut) || 'Non renseigné'}</td>
                    </tr>
                    <tr>
                      <td className="ov-info-label">Échéance</td>
                      <td className="ov-info-value">{fmtDate(project.dateEcheance) || 'Non renseignée'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Card 3: Active volets */}
              <div className="ov-card">
                <div className="ov-card-title">Volets actifs</div>
                <div className="ov-volets-list">
                  {(project.volets || []).map((v) => {
                    const vPct = getVoletProgress(v);
                    const isClient = v.type === 'CLIENT';
                    const voletName = isClient ? clientName : (v.partenaireNom || 'Partenaire');
                    return (
                      <div
                        key={v.id}
                        className="ov-volet-row"
                        onClick={() => setActiveTab(isClient ? 'volet-client' : `volet-partenaire-${v.id}`)}
                        style={{ cursor: 'pointer' }}
                      >
                        <div className="ov-volet-row-left">
                          <div className={`ov-volet-icon ${isClient ? 'client' : 'partner'}`}>
                            <Icon name={isClient ? 'building' : 'partner'} size={16} />
                          </div>
                          <div>
                            <div className={`ov-volet-name ${isClient ? 'client' : 'partner'}`}>
                              {isClient ? 'Volet client' : 'Volet partenaire'}
                            </div>
                            <div className="ov-volet-sub">{voletName} · {vPct}%</div>
                          </div>
                        </div>
                        <div className="ov-volet-row-right">
                          <span className="ov-status-pill encours">● {vPct}% approuvés</span>
                          <span className="ov-chevron">›</span>
                        </div>
                      </div>
                    );
                  })}
                  {(!project.volets || project.volets.length === 0) && (
                    <div className="ov-empty-msg">Aucun volet configuré.</div>
                  )}
                </div>
              </div>
            </div>

            {/* ── Row 2: Workflow + Next deadline ── */}
            <div className="ov-bottom-row">

              <div className="ov-card ov-card-workflow">
                <div className="ov-card-title">Sujets du volet client</div>
                {clientSteps.length > 0 ? (
                  <div className="ov-sujets-preview">
                    {clientSteps.map((step) => {
                      const meta = sujetStatusMeta(step.statut);
                      return (
                        <div key={step.id} className="ov-sujet-row">
                          <span className="ov-sujet-name">{step.nom}</span>
                          <span className={`prj-sujet-status ${meta.cls}`}>{meta.label}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="ov-empty-msg">Aucun sujet d'échange défini.</div>
                )}
              </div>

              {/* Next deadline */}
              <div className="ov-card ov-card-deadline">
                <div className="ov-card-title">Prochaine échéance</div>
                {nextDeadlineDate ? (
                  <div className="ov-deadline-content">
                    <div className="ov-deadline-date">
                      <div className="ov-deadline-day">{dDay}</div>
                      <div className="ov-deadline-month">{dMonth}</div>
                    </div>
                    <div className="ov-deadline-info">
                      <div className="ov-deadline-title">
                        {nextStep ? nextStep.nom : 'Échéance du projet'}
                      </div>
                      <div className="ov-deadline-sub">
                        {clientName} · {clientVoletForOverview?.type === 'CLIENT' ? 'Volet client' : 'Volet partenaire'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="ov-empty-msg">Aucune échéance renseignée.</div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Tab: ALL TASKS (Tâches) ────────────────────────────── */}
      {activeTab === 'tasks' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Toutes les tâches du projet</h3>
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => setIsTaskModalOpen(true)}
            >
              <Icon name="plus" size={14} />
              <span>Nouvelle tâche</span>
            </button>
          </div>
          <div className="prj-tasks-list">
            {project.volets?.flatMap((v) => v.taches || []).length > 0 ? (
              project.volets?.flatMap((v) => v.taches || []).map((t) => (
                <div key={t.id} className="prj-task-row">
                  <div className="prj-task-left">
                    <input
                      type="checkbox"
                      className="prj-task-checkbox"
                      checked={t.statut === 'TERMINEE'}
                      onChange={() => handleToggleTask(t)}
                    />
                    <div className="prj-task-info">
                      <span className={`prj-task-title ${t.statut === 'TERMINEE' ? 'done' : ''}`}>
                        {t.titre}
                      </span>
                      <span className="prj-task-due">
                        {t.dateEcheance ? `Échéance : ${t.dateEcheance}` : 'Sans échéance'} · {t.responsableNom ? `Assigné à ${t.responsableNom}` : 'Non assigné'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`prj-task-status-pill ${
                      t.statut === 'TERMINEE' ? 'cloture' : t.statut === 'EN_COURS' ? 'encours' : 'afaire'
                    }`}
                  >
                    {t.statut}
                  </span>
                </div>
              ))
            ) : (
              <div className="prj-empty-list">Aucune tâche enregistrée dans ce projet.</div>
            )}
          </div>
        </div>
      )}

      {/* ── Tab: MEETINGS (Réunions) ───────────────────────────── */}
      {activeTab === 'meetings' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Réunions de coordination du projet</h3>
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => setIsMeetingModalOpen(true)}
            >
              <Icon name="plus" size={14} />
              <span>Planifier une réunion</span>
            </button>
          </div>
          {loadingMeetings ? (
            <div className="prj-empty-list">Chargement des réunions...</div>
          ) : meetings.length > 0 ? (
            <div className="prj-tasks-list">
              {meetings.map((m) => {
                const d = m.dateDebut ? new Date(m.dateDebut) : null;
                const formattedDate = d ? d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'N/D';
                return (
                  <div key={m.id} className="prj-task-row" style={{ alignItems: 'center' }}>
                    <div className="prj-task-left">
                      <div className="prj-task-info">
                        <span className="prj-task-title" style={{ fontSize: '15px' }}>{m.titre}</span>
                        <span className="prj-task-due">
                          {formattedDate} · {m.type === 'PRESENTIELLE' ? 'Présentielle' : 'Conférence Visio'} · Par {m.auteurNom || 'Manager'}
                        </span>
                        {m.description && (
                          <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
                            {m.description}
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {m.lienVisio && (
                        <a
                          href={m.lienVisio}
                          target="_blank"
                          rel="noreferrer"
                          className="prj-btn-outline"
                          style={{ textDecoration: 'none', fontSize: '12px', padding: '4px 10px' }}
                        >
                          Visio
                        </a>
                      )}
                      <button
                        type="button"
                        className="prj-btn-outline"
                        style={{ fontSize: '12px', padding: '4px 10px', color: '#059669', borderColor: '#a7f3d0' }}
                        onClick={() => handleRespondMeeting(m.id, 'ACCEPTE')}
                      >
                        Accepter
                      </button>
                      <button
                        type="button"
                        className="prj-btn-outline"
                        style={{ fontSize: '12px', padding: '4px 10px', color: '#dc2626', borderColor: '#fecaca' }}
                        onClick={() => handleRespondMeeting(m.id, 'REFUSE')}
                      >
                        Refuser
                      </button>
                      <span className={`prj-task-status-pill ${m.statut === 'ANNULEE' ? 'afaire' : 'cloture'}`}>
                        {m.statut}
                      </span>
                      {m.statut !== 'ANNULEE' && (
                        <button
                          type="button"
                          className="prj-btn-outline"
                          style={{ fontSize: '12px', padding: '4px 8px' }}
                          onClick={() => handleDeleteMeeting(m.id)}
                          title="Annuler la réunion"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="prj-empty-list">
              Aucune réunion programmée pour ce projet. Cliquez sur <strong>+ Planifier une réunion</strong> pour en fixer une.
            </div>
          )}
        </div>
      )}

      {/* ── Tab: DOCUMENTS ─────────────────────────────────────── */}
      {activeTab === 'documents' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Documents et livrables du projet</h3>
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => setIsDocModalOpen(true)}
            >
              <Icon name="upload" size={14} />
              <span>Déposer un document</span>
            </button>
          </div>
          {loadingDocuments ? (
            <div className="prj-empty-list">Chargement des documents...</div>
          ) : documents.length > 0 ? (
            <table className="prj-table">
              <thead>
                <tr>
                  <th>Nom du fichier</th>
                  <th>Volet</th>
                  <th>Déposé par</th>
                  <th>Date d'ajout</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => {
                  const dateStr = doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('fr-FR') : 'N/D';
                  return (
                    <tr key={doc.id}>
                      <td style={{ fontWeight: 600 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <Icon name="file" size={15} />
                          {doc.nom}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', color: '#64748b' }}>
                          {doc.voletId ? `Volet #${doc.voletId}` : 'Global projet'}
                        </span>
                      </td>
                      <td>{doc.deposeParNom || 'Utilisateur'}</td>
                      <td>{dateStr}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="prj-btn-outline"
                          style={{ fontSize: '12px', padding: '4px 10px', marginRight: '6px' }}
                          onClick={() => handleDownloadDoc(doc)}
                        >
                          Télécharger
                        </button>
                        <button
                          type="button"
                          className="prj-btn-outline"
                          style={{ fontSize: '12px', padding: '4px 8px', color: '#dc2626', borderColor: '#fecaca' }}
                          onClick={() => handleDeleteDoc(doc.id)}
                          title="Supprimer le document"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="prj-empty-list">
              Zone de dépôt sécurisée. Aucun document n'a été déposé pour ce projet pour le moment.
            </div>
          )}
        </div>
      )}

      {/* ── Tab: HISTORY (Historique) ──────────────────────────── */}
      {activeTab === 'history' && canSeeProjectHistory && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Historique du projet</h3>
           
          </div>
          {loadingHistory ? (
            <div className="prj-empty-list">Chargement du journal d'audit...</div>
          ) : historyList.length > 0 ? (
            <div className="prj-history-timeline">
              {historyList.map((item) => {
                const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleString('fr-FR') : 'N/D';
                return (
                  <div key={item.id} className="prj-history-item">
                    <div className="prj-history-time">{dateStr}</div>
                    <div className="prj-history-content">
                      <div className="prj-history-action">
                        {item.resume || item.details || item.action}
                      </div>
                      <div className="prj-history-desc">
                        {item.utilisateurRoleLabel ? `${item.utilisateurRoleLabel} · ` : ''}
                        <strong>{item.utilisateurNom || 'Système'}</strong>
                        {item.utilisateurEmail ? ` (${item.utilisateurEmail})` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="prj-empty-list">
              Aucune entrée dans le journal d'audit pour ce projet.
            </div>
          )}
        </div>
      )}

      {/* ── Modal: Planifier une réunion ─────────────────────── */}
      {isMeetingModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsMeetingModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Planifier une réunion sur ce projet</h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsMeetingModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateMeeting}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Intitulé de la réunion *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Point d'avancement technique"
                    value={newMeetingData.titre}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, titre: e.target.value })}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label>Date & Heure début *</label>
                    <input
                      type="datetime-local"
                      required
                      value={newMeetingData.dateDebut}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, dateDebut: e.target.value })}
                    />
                  </div>
                  <div>
                    <label>Date & Heure fin</label>
                    <input
                      type="datetime-local"
                      value={newMeetingData.dateFin}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, dateFin: e.target.value })}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label>Format</label>
                    <select
                      value={newMeetingData.type}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, type: e.target.value })}
                    >
                      <option value="CONFERENCE">Conférence visio</option>
                      <option value="PRESENTIELLE">Présentielle</option>
                    </select>
                  </div>
                  <div>
                    <label>Lien Visio</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={newMeetingData.lienVisio}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, lienVisio: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label>Ordre du jour / Précisions</label>
                  <textarea
                    rows={3}
                    placeholder="Sujets abordés..."
                    value={newMeetingData.description}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button
                  type="button"
                  className="prj-btn-outline"
                  onClick={() => setIsMeetingModalOpen(false)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="prj-btn-primary-action"
                  disabled={isSubmittingMeeting}
                >
                  {isSubmittingMeeting ? 'Création...' : 'Créer la réunion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Déposer un document ─────────────────────────── */}
      {isDocModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsDocModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Déposer un document</h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsDocModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleUploadDoc}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Fichier à téléverser *</label>
                  <input
                    type="file"
                    required
                    onChange={(e) => setSelectedDocFile(e.target.files[0])}
                  />
                </div>
                <div>
                  <label>Rattacher à un volet spécifique (optionnel)</label>
                  <select
                    value={docVoletId}
                    onChange={(e) => setDocVoletId(e.target.value)}
                  >
                    <option value="">-- Projet global (tous volets) --</option>
                    {project.volets?.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.type === 'CLIENT' ? 'Volet Client' : `Volet Partenaire : ${v.partenaireNom || v.partenaireId}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button
                  type="button"
                  className="prj-btn-outline"
                  onClick={() => setIsDocModalOpen(false)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="prj-btn-primary-action"
                  disabled={isUploadingDoc}
                >
                  {isUploadingDoc ? 'Téléversement...' : 'Téléverser le document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Create Task ─────────────────────────────────── */}
      {isTaskModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsTaskModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Nouvelle tâche</h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsTaskModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateTask}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Titre de la tâche *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Rédaction du dossier d'agrément"
                    value={newTaskData.titre}
                    onChange={(e) => setNewTaskData({ ...newTaskData, titre: e.target.value })}
                  />
                </div>
                <div>
                  <label>Description</label>
                  <textarea
                    rows={3}
                    placeholder="Précisions sur les livrables attendus..."
                    value={newTaskData.description}
                    onChange={(e) => setNewTaskData({ ...newTaskData, description: e.target.value })}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label>Priorité</label>
                    <select
                      value={newTaskData.priorite}
                      onChange={(e) => setNewTaskData({ ...newTaskData, priorite: e.target.value })}
                    >
                      <option value="BASSE">Basse</option>
                      <option value="NORMALE">Normale</option>
                      <option value="HAUTE">Haute</option>
                      <option value="URGENTE">Urgente</option>
                    </select>
                  </div>
                  <div>
                    <label>Date d'échéance</label>
                    <input
                      type="date"
                      value={newTaskData.dateEcheance}
                      onChange={(e) => setNewTaskData({ ...newTaskData, dateEcheance: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button
                  type="button"
                  className="prj-btn-outline"
                  onClick={() => setIsTaskModalOpen(false)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="prj-btn-primary-action"
                  disabled={isSubmittingTask}
                >
                  {isSubmittingTask ? 'Création...' : 'Créer la tâche'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDecisionModalOpen && selectedStepForDecision && (
        <div className="prj-modal-backdrop" onClick={() => setIsDecisionModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>
                {decisionAction === 'APPROUVER' && 'Approuver le sujet'}
                {decisionAction === 'SOUMETTRE_VALIDATION' && 'Soumettre à validation'}
                {decisionAction === 'ROUVRIR' && 'Rouvrir le sujet'}
              </h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="prj-detail-modal-body-pad">
              <p style={{ margin: 0, fontSize: '13.5px', color: '#475569' }}>
                {decisionAction === 'ROUVRIR'
                  ? `Expliquez pourquoi le sujet « ${selectedStepForDecision.nom} » doit être rouvert. L'historique reste intact.`
                  : `Action sur le sujet « ${selectedStepForDecision.nom} ».`}
              </p>
              <div>
                <label>
                  {decisionAction === 'ROUVRIR' ? 'Motif de révision *' : 'Commentaire'}
                </label>
                <textarea
                  rows={3}
                  required={decisionAction === 'ROUVRIR'}
                  placeholder={
                    decisionAction === 'ROUVRIR'
                      ? 'Ex: contrainte technique, les plans précédents ne sont plus valides…'
                      : 'Commentaire optionnel'
                  }
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                />
              </div>
            </div>
            <div className="prj-detail-modal-footer">
              <button
                type="button"
                className="prj-btn-outline"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                Annuler
              </button>
              <button
                type="button"
                className={decisionAction === 'ROUVRIR' ? 'prj-btn-step-reject' : 'prj-btn-step-validate'}
                disabled={isSubmittingDecision}
                onClick={handleSubmitDecision}
              >
                {isSubmittingDecision
                  ? 'Traitement...'
                  : decisionAction === 'ROUVRIR'
                  ? 'Confirmer la réouverture'
                  : decisionAction === 'SOUMETTRE_VALIDATION'
                  ? 'Soumettre'
                  : 'Confirmer l’approbation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isSujetModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsSujetModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Nouveau sujet d'échange</h3>
              <button type="button" className="prj-detail-modal-close-btn" onClick={() => setIsSujetModalOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateSujet}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Titre du sujet *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Validation des plans électriques"
                    value={newSujetNom}
                    onChange={(e) => setNewSujetNom(e.target.value)}
                  />
                </div>
                <div>
                  <label>Validateur attendu</label>
                  <select value={newSujetRole} onChange={(e) => setNewSujetRole(e.target.value)}>
                    <option value="CLIENT">Client</option>
                    <option value="PARTENAIRE">Partenaire</option>
                    <option value="ENTREPRISE">Entreprise</option>
                  </select>
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button type="button" className="prj-btn-outline" onClick={() => setIsSujetModalOpen(false)}>Annuler</button>
                <button type="submit" className="prj-btn-primary-action" disabled={isSubmittingSujet}>
                  {isSubmittingSujet ? 'Création...' : 'Ouvrir le sujet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
