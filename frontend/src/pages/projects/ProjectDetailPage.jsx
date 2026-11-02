// src/pages/projects/ProjectDetailPage.jsx
import { useState, useEffect, useMemo, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './ProjectDetail.css';

export default function ProjectDetailPage({
  project: initialProject,
  projectId: propProjectId,
  onBack,
  onProjectUpdated,
  currentUser
}) {
  const [project, setProject] = useState(initialProject || null);
  const [loading, setLoading] = useState(!initialProject);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'volet-client' | 'volet-{id}' | 'tasks' | 'meetings' | 'documents' | 'history'
  const isClient = currentUser?.role?.toUpperCase() === 'CLIENT';

  // Modals state
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [selectedStepForDecision, setSelectedStepForDecision] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROUVER'); // 'APPROUVER' | 'REJETER'
  const [decisionComment, setDecisionComment] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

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

  // Open step decision modal
  const handleOpenDecision = (step, action) => {
    setSelectedStepForDecision(step);
    setDecisionAction(action);
    setDecisionComment('');
    setIsDecisionModalOpen(true);
  };

  // Submit step decision
  const handleSubmitDecision = async () => {
    if (!selectedStepForDecision) return;
    try {
      setIsSubmittingDecision(true);
      await api.post(`/projects/steps/${selectedStepForDecision.id}/decision`, {
        action: decisionAction,
        commentaire: decisionComment.trim()
      });
      setIsDecisionModalOpen(false);
      setSelectedStepForDecision(null);
      await fetchProjectDetails();
    } catch (err) {
      console.error('Erreur validation/rejet étape:', err);
      alert(err.response?.data?.error || 'Erreur lors de la décision sur l’étape.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  // Helper stats for active volet
  const voletTasks = activeVolet?.taches || [];
  const completedVoletTasks = voletTasks.filter((t) => t.statut === 'TERMINEE').length;
  const totalVoletTasks = voletTasks.length;

  const voletSteps = activeVolet?.etapes || [];
  const currentStepIndex = voletSteps.findIndex((s) => s.statut === 'EN_COURS');
  const currentStepNumber = currentStepIndex !== -1 ? currentStepIndex + 1 : voletSteps.length;
  const totalSteps = voletSteps.length;

  const voletProgress = totalSteps > 0
    ? Math.round((voletSteps.filter((s) => s.statut === 'VALIDEE').length / totalSteps) * 100)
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
      {/* ── Breadcrumb & Back ──────────────────────────────────── */}
      <div className="prj-detail-breadcrumb">
        <button type="button" className="prj-detail-back-btn" onClick={onBack}>
          <Icon name="arrow" size={13} style={{ transform: 'rotate(180deg)' }} />
          <span>Retour aux projets</span>
        </button>
        <span style={{ color: '#cbd5e1' }}>/</span>
        <span>Projets</span>
        <span style={{ color: '#cbd5e1' }}>/</span>
        <span>{project.code || `PRJ-0${project.id}`}</span>
      </div>

      {/* ── Project Header Card ────────────────────────────────── */}
      <div className="prj-detail-header-card">
        <div className="prj-detail-header-left">
          <div className="prj-detail-avatar">{initialLetter}</div>
          <div>
            <div className="prj-detail-code-row">
              <span>{project.code || `PRJ-0${project.id}`}</span>
              <span style={{ color: '#cbd5e1' }}>·</span>
              <span style={{ color: '#0284c7' }}>{project.statut || 'EN COURS'}</span>
            </div>
            <h1 className="prj-detail-title">{project.nom}</h1>
            <p className="prj-detail-subtitle">
              Client: <strong>{clientName}</strong> · Manager: <strong>{managerName} (CBE)</strong> · Échéance: {project.dateEcheance || 'Non définie'}
            </p>
          </div>
        </div>

        <div className="prj-detail-header-actions">
          {!isClient && (
            <button type="button" className="prj-btn-outline" onClick={() => setActiveTab('overview')}>
              Modifier
            </button>
          )}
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
              <span>+ Planifier un échange</span>
            </button>
          ) : (
            <button
              type="button"
              className="prj-btn-primary-action"
              onClick={() => setIsTaskModalOpen(true)}
            >
              <Icon name="plus" size={15} />
              <span>+ Nouvelle action</span>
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

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'volet-client' ? 'active' : ''}`}
          onClick={() => setActiveTab('volet-client')}
        >
          Volet client {activeTab === 'volet-client' && '(actif)'}
        </button>

        {!isClient && voletsPartenaire.map((vp) => (
          <button
            key={vp.id}
            type="button"
            className={`prj-detail-tab-btn ${activeTab === `volet-partenaire-${vp.id}` ? 'active' : ''}`}
            onClick={() => setActiveTab(`volet-partenaire-${vp.id}`)}
          >
            Volet {vp.partenaireNom || `Partenaire #${vp.partenaireId}`}
          </button>
        ))}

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

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          Historique
        </button>
      </nav>

      {/* ── Tab: VOLET CLIENT & VOLET PARTENAIRE ───────────────── */}
      {(activeTab === 'volet-client' || activeTab.startsWith('volet-partenaire-')) && activeVolet && (
        <>
          {/* Volet Hero Card */}
          <div className="prj-volet-hero-card">
            <div className="prj-volet-hero-left">
              <div className="prj-volet-hero-icon">
                <Icon name={activeVolet.type === 'CLIENT' ? 'building' : 'users'} size={22} />
              </div>
              <div>
                <div className="prj-volet-hero-tag">
                  {activeVolet.type === 'CLIENT' ? 'VOLET CLIENT' : 'VOLET PARTENAIRE'}
                </div>
                <h2 className="prj-volet-hero-title">
                  {activeVolet.type === 'CLIENT'
                    ? clientName
                    : (activeVolet.partenaireNom || 'Partenaire assigné')}
                </h2>
                <p className="prj-volet-hero-desc">
                  {activeVolet.type === 'CLIENT'
                    ? (project.description || 'Suivi des démarches administratives, autorisations et conformité locale')
                    : `Collaboration technique et livrables sous secret professionnel cloisonné.`}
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
                ⚙ Configurer le volet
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
                  Étape {currentStepNumber} / {totalSteps || 4}
                </div>
                <div className="prj-volet-kpi-label">Workflow actuel</div>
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

          {/* Two-Column Grid: Workflow & Tasks */}
          <div className="prj-volet-content-grid">
            {/* Left Box: Workflow Stepper */}
            <div className="prj-detail-box">
              <div className="prj-detail-box-header">
                <h3 className="prj-detail-box-title">Workflow du volet</h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  {voletSteps.filter((s) => s.statut === 'VALIDEE').length}/{totalSteps} validées
                </span>
              </div>

              <div className="prj-workflow-stepper">
                {voletSteps.length > 0 ? (
                  voletSteps.map((step, idx) => {
                    const isDone = step.statut === 'VALIDEE';
                    const isCurrent = step.statut === 'EN_COURS';
                    const isRejected = step.statut === 'REJETEE';
                    const isFuture = step.statut === 'A_VENIR' || (!isDone && !isCurrent && !isRejected);

                    let circleClass = 'future';
                    if (isDone) circleClass = 'done';
                    if (isCurrent) circleClass = 'current';
                    if (isRejected) circleClass = 'rejected';

                    return (
                      <div
                        key={step.id || idx}
                        className={`prj-workflow-step-item ${isDone ? 'is-done' : ''}`}
                      >
                        {/* Circle */}
                        <div className={`prj-step-indicator-circle ${circleClass}`}>
                          {isDone ? <Icon name="check" size={14} /> : isRejected ? '✕' : step.ordre || idx + 1}
                        </div>

                        {/* Step Details */}
                        <div className="prj-step-details">
                          <div style={{ flex: 1 }}>
                            <div className="prj-step-name">{step.nom}</div>
                            <div className="prj-step-subtext">
                              {isDone && (
                                <span style={{ color: '#10b981', fontWeight: 500 }}>
                                  ✓ Validée {step.decisionParNom ? `par ${step.decisionParNom}` : ''} {step.decisionAt ? `le ${new Date(step.decisionAt).toLocaleDateString('fr-FR')}` : ''}
                                </span>
                              )}
                              {isCurrent && (
                                <span>Responsable validation : <strong>{step.roleAutorise || 'ENTREPRISE'}</strong></span>
                              )}
                              {isRejected && (
                                <span style={{ color: '#ef4444' }}>
                                  Rejetée: {step.decisionCommentaire || 'Motif non précisé'}
                                </span>
                              )}
                              {isFuture && <span>À venir dans le parcours</span>}
                            </div>

                            {/* Action buttons if current step and user has authorization */}
                            {isCurrent && (
                              <div className="prj-step-actions-row">
                                <button
                                  type="button"
                                  className="prj-btn-step-validate"
                                  onClick={() => handleOpenDecision(step, 'APPROUVER')}
                                >
                                  <Icon name="check" size={12} />
                                  <span>Valider l'étape</span>
                                </button>
                                <button
                                  type="button"
                                  className="prj-btn-step-reject"
                                  onClick={() => handleOpenDecision(step, 'REJETER')}
                                >
                                  <span>Rejeter</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {isCurrent && (
                            <span className="prj-step-badge-encours">
                              <span className="dot" />
                              <span>En cours</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="prj-empty-list">Aucune étape définie pour ce workflow.</div>
                )}
              </div>
            </div>

            {/* Right Box: Tasks List */}
            <div className="prj-detail-box">
              <div className="prj-detail-box-header">
                <h3 className="prj-detail-box-title">Tâches du volet</h3>
                <button
                  type="button"
                  className="prj-btn-text-action"
                  onClick={() => setIsTaskModalOpen(true)}
                >
                  <Icon name="plus" size={13} />
                  <span>Ajouter</span>
                </button>
              </div>

              <div className="prj-tasks-list">
                {voletTasks.length > 0 ? (
                  voletTasks.map((t) => {
                    const isDone = t.statut === 'TERMINEE';
                    return (
                      <div key={t.id} className="prj-task-row">
                        <div className="prj-task-left">
                          <input
                            type="checkbox"
                            className="prj-task-checkbox"
                            checked={isDone}
                            onChange={() => handleToggleTask(t)}
                            title="Marquer comme terminée"
                          />
                          <div className="prj-task-info">
                            <span className={`prj-task-title ${isDone ? 'done' : ''}`}>
                              {t.titre}
                            </span>
                            <span className="prj-task-due">
                              {t.dateEcheance ? `Échéance : ${t.dateEcheance}` : 'Sans échéance'} · {t.responsableNom ? `Assigné à ${t.responsableNom}` : 'Non assigné'}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`prj-task-status-pill ${
                            isDone ? 'cloture' : t.statut === 'EN_COURS' ? 'encours' : 'afaire'
                          }`}
                        >
                          {isDone ? 'TERMINE' : t.statut === 'EN_COURS' ? 'EN COURS' : 'A FAIRE'}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="prj-empty-list">
                    Aucune tâche pour l'instant. Cliquez sur <strong>+ Ajouter</strong> pour en créer une.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Cloisonnement Banner */}
          <div className="prj-privacy-banner">
            <div className="prj-privacy-icon">
              <Icon name="shield" size={24} />
            </div>
            <div>
              <div className="prj-privacy-title">Données de volet cloisonnées</div>
              <p className="prj-privacy-text">
                Ce volet et ses documents sont strictement visibles par CBE et ce client. Aucun partenaire n'a accès à ces informations.
              </p>
            </div>
          </div>
        </>
      )}

      {/* ── Tab: OVERVIEW (Vue d'ensemble) ─────────────────────── */}
      {activeTab === 'overview' && (
        <div className="prj-overview-figma-grid">
          {/* ── Top Row: 3 Boxes (Gauge, Infos, Volets) ── */}
          <div className="prj-overview-top-row">
            {/* Box 1: Gauge */}
            <div className="prj-gauge-card">
              <div className="prj-gauge-circle-wrap">
                <svg width="130" height="130" viewBox="0 0 130 130">
                  <circle
                    cx="65"
                    cy="65"
                    r="52"
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="10"
                  />
                  <circle
                    cx="65"
                    cy="65"
                    r="52"
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="10"
                    strokeDasharray={2 * Math.PI * 52}
                    strokeDashoffset={2 * Math.PI * 52 * (1 - (project.avancement || 0) / 100)}
                    strokeLinecap="round"
                    transform="rotate(-90 65 65)"
                  />
                </svg>
                <div className="prj-gauge-center-content">
                  <span className="prj-gauge-value">{project.avancement || 0}%</span>
                  <span className="prj-gauge-subtext">Avancement global</span>
                </div>
              </div>
            </div>

            {/* Box 2: Informations */}
            <div className="prj-info-box-card">
              <h3 className="prj-info-box-title">Informations</h3>
              <div className="prj-info-box-rows">
                <div className="prj-info-box-row">
                  <span className="prj-info-box-label">Client</span>
                  <span className="prj-info-box-val">{clientName || 'Atlas Industries'}</span>
                </div>
                <div className="prj-info-box-row">
                  <span className="prj-info-box-label">Manager</span>
                  <span className="prj-info-box-val">{managerName || 'Sarah Amrani'}</span>
                </div>
                <div className="prj-info-box-row">
                  <span className="prj-info-box-label">Début</span>
                  <span className="prj-info-box-val">{project.dateDebut || '12 avril 2027'}</span>
                </div>
                <div className="prj-info-box-row">
                  <span className="prj-info-box-label">Échéance</span>
                  <span className="prj-info-box-val">{project.dateEcheance || '28 juin 2027'}</span>
                </div>
              </div>
            </div>

            {/* Box 3: Volets actifs / Equipe */}
            <div className="prj-volets-box-card">
              <h3 className="prj-info-box-title">{isClient ? 'Volet & Accompagnement' : 'Volets actifs'}</h3>
              
              {/* Client Volet Card */}
              <div
                className="prj-volet-mini-item"
                onClick={() => setActiveTab('volet-client')}
                title="Consulter le volet client"
              >
                <div className="prj-volet-mini-left">
                  <div className="prj-volet-mini-icon">
                    <Icon name="users" size={18} />
                  </div>
                  <div>
                    <div className="prj-volet-mini-title">Volet client</div>
                    <div className="prj-volet-mini-sub">{clientName} · {project.avancement || 0}%</div>
                  </div>
                </div>
                <div className="prj-volet-mini-right">
                  <span className="prj-status-pill encours">● En cours</span>
                  <Icon name="arrow" size={14} />
                </div>
              </div>

              {/* Si NON CLIENT (Manager / Admin) on montre le volet partenaire */}
              {!isClient && voletsPartenaire.map((vp) => (
                <div
                  key={vp.id}
                  className="prj-volet-mini-item"
                  onClick={() => setActiveTab(`volet-partenaire-${vp.id}`)}
                >
                  <div className="prj-volet-mini-left">
                    <div className="prj-volet-mini-icon partner">
                      <Icon name="partner" size={18} />
                    </div>
                    <div>
                      <div className="prj-volet-mini-title">Volet partenaire</div>
                      <div className="prj-volet-mini-sub">{vp.partenaireNom || 'Cloud Integrator'}</div>
                    </div>
                  </div>
                  <div className="prj-volet-mini-right">
                    <span className="prj-status-pill encours">● En cours</span>
                    <Icon name="arrow" size={14} />
                  </div>
                </div>
              ))}

              {/* Si CLIENT : on affiche sa ligne de contact privilégiée avec son Manager CBE dédié */}
              {isClient && (
                <div
                  className="prj-volet-mini-item"
                  onClick={() => {
                    setActiveTab('meetings');
                    setIsMeetingModalOpen(true);
                  }}
                  title="Planifier un point d'échange"
                >
                  <div className="prj-volet-mini-left">
                    <div className="prj-volet-mini-icon partner">
                      <Icon name="calendar" size={18} />
                    </div>
                    <div>
                      <div className="prj-volet-mini-title">Manager CBE dédié</div>
                      <div className="prj-volet-mini-sub">{managerName} · Point de contact</div>
                    </div>
                  </div>
                  <div className="prj-volet-mini-right">
                    <span style={{ fontSize: '11px', color: '#0284c7', fontWeight: 600 }}>Planifier</span>
                    <Icon name="arrow" size={14} />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── Bottom Row: Workflow Stepper & Prochaine Echéance ── */}
          <div className="prj-overview-bottom-row">
            {/* Box 4: Horizontal Workflow Stepper */}
            <div className="prj-stepper-box-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <h3 className="prj-info-box-title" style={{ margin: 0 }}>Workflow du volet client</h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  {voletSteps.filter((s) => s.statut === 'VALIDEE').length}/{voletSteps.length || 5} validées
                </span>
              </div>

              {/* Stepper horizontal line */}
              <div className="prj-h-stepper-container">
                <div className="prj-h-stepper-line">
                  <div
                    className="prj-h-stepper-line-fill"
                    style={{
                      width: `${
                        voletSteps.length > 1
                          ? (voletSteps.filter((s) => s.statut === 'VALIDEE').length / (voletSteps.length - 1)) * 100
                          : 50
                      }%`
                    }}
                  />
                </div>

                {voletSteps.length > 0 ? (
                  voletSteps.map((step, idx) => {
                    const isDone = step.statut === 'VALIDEE';
                    const isCurrent = step.statut === 'EN_COURS';
                    const isRejected = step.statut === 'REJETEE';
                    let circleClass = 'future';
                    if (isDone) circleClass = 'done';
                    if (isCurrent) circleClass = 'current';
                    if (isRejected) circleClass = 'rejected';

                    return (
                      <div key={step.id || idx} className="prj-h-step-node">
                        <div className={`prj-h-step-circle ${circleClass}`}>
                          {isDone ? <Icon name="check" size={14} /> : isRejected ? '✕' : step.ordre || idx + 1}
                        </div>
                        <span className="prj-h-step-name">{step.nom}</span>
                      </div>
                    );
                  })
                ) : (
                  ['Cadrage', 'Préparation', 'Migration', 'Recette', 'Validation'].map((name, idx) => (
                    <div key={idx} className="prj-h-step-node">
                      <div className={`prj-h-step-circle ${idx < 3 ? 'done' : idx === 3 ? 'current' : 'future'}`}>
                        {idx < 3 ? <Icon name="check" size={14} /> : idx + 1}
                      </div>
                      <span className="prj-h-step-name">{name}</span>
                    </div>
                  ))
                )}
              </div>

              {/* Client Action Callout if current step is assignable to client */}
              {isClient && voletSteps.find((s) => s.statut === 'EN_COURS' && s.roleAutorise === 'CLIENT') && (
                <div
                  style={{
                    marginTop: '24px',
                    padding: '14px 18px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '16px'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '13.5px', color: '#1e40af' }}>
                      Étape en attente de votre décision : {voletSteps.find((s) => s.statut === 'EN_COURS' && s.roleAutorise === 'CLIENT')?.nom}
                    </div>
                    <div style={{ fontSize: '12px', color: '#3b82f6', marginTop: '2px' }}>
                      Vous êtes désigné validateur titulaire de cette étape du projet.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="prj-btn-primary-action"
                      style={{ padding: '6px 14px', fontSize: '12.5px' }}
                      onClick={() => handleOpenDecision(voletSteps.find((s) => s.statut === 'EN_COURS' && s.roleAutorise === 'CLIENT'), 'APPROUVER')}
                    >
                      ✓ Valider l'étape
                    </button>
                    <button
                      type="button"
                      className="prj-btn-outline"
                      style={{ padding: '6px 14px', fontSize: '12.5px', borderColor: '#ef4444', color: '#ef4444' }}
                      onClick={() => handleOpenDecision(voletSteps.find((s) => s.statut === 'EN_COURS' && s.roleAutorise === 'CLIENT'), 'REJETER')}
                    >
                      Demander corrections
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Box 5: Prochaine Echéance */}
            <div className="prj-deadline-box-card">
              <h3 className="prj-info-box-title" style={{ margin: '0 0 12px 0' }}>Prochaine échéance</h3>
              <div className="prj-deadline-item">
                <div className="prj-deadline-badge">
                  <span className="prj-deadline-day">18</span>
                  <span className="prj-deadline-month">JUIN</span>
                </div>
                <div className="prj-deadline-content">
                  <div className="prj-deadline-title">
                    {voletSteps.find((s) => s.statut === 'EN_COURS')?.nom || 'Validation de la recette'}
                  </div>
                  <div className="prj-deadline-sub">{clientName} · Volet client</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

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
              <span>+ Nouvelle tâche</span>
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
              <span>+ Planifier une réunion</span>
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
              <span>+ Déposer un document</span>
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
      {activeTab === 'history' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Journal d'audit et historique du projet</h3>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Traçabilité certifiée (RG-20)
            </span>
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
                        <span style={{ color: '#0284c7', marginRight: '6px' }}>[{item.action}]</span>
                        {item.details || item.entiteType}
                      </div>
                      <div className="prj-history-desc">
                        Effectué par : <strong>{item.utilisateurNom || 'Système'}</strong>
                        {item.ip ? ` · IP: ${item.ip}` : ''}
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
          <div className="prj-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-modal-header">
              <h3>Planifier une réunion sur ce projet</h3>
              <button
                type="button"
                className="prj-modal-close-btn"
                onClick={() => setIsMeetingModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateMeeting}>
              <div className="prj-modal-body-pad">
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
              <div className="prj-modal-footer">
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
          <div className="prj-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-modal-header">
              <h3>Déposer un document</h3>
              <button
                type="button"
                className="prj-modal-close-btn"
                onClick={() => setIsDocModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleUploadDoc}>
              <div className="prj-modal-body-pad">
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
              <div className="prj-modal-footer">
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
          <div className="prj-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-modal-header">
              <h3>Nouvelle tâche</h3>
              <button
                type="button"
                className="prj-modal-close-btn"
                onClick={() => setIsTaskModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateTask}>
              <div className="prj-modal-body-pad">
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
              <div className="prj-modal-footer">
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

      {/* ── Modal: Step Decision (Validate / Reject) ────────────── */}
      {isDecisionModalOpen && selectedStepForDecision && (
        <div className="prj-modal-backdrop" onClick={() => setIsDecisionModalOpen(false)}>
          <div className="prj-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-modal-header">
              <h3>
                {decisionAction === 'APPROUVER' ? 'Validation de l’étape' : 'Rejet de l’étape'}
              </h3>
              <button
                type="button"
                className="prj-modal-close-btn"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="prj-modal-body-pad">
              <p style={{ margin: 0, fontSize: '13.5px', color: '#475569' }}>
                Vous vous apprêtez à {decisionAction === 'APPROUVER' ? 'valider' : 'rejeter'} l'étape{' '}
                <strong>« {selectedStepForDecision.nom} »</strong>.
              </p>
              <div>
                <label>Commentaire / Motif {decisionAction === 'REJETER' && '*'}</label>
                <textarea
                  rows={3}
                  required={decisionAction === 'REJETER'}
                  placeholder={
                    decisionAction === 'APPROUVER'
                      ? 'Commentaire optionnel (ex: Documents vérifiés et conformes)'
                      : 'Indiquez la raison du rejet ou les correctifs attendus...'
                  }
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                />
              </div>
            </div>
            <div className="prj-modal-footer">
              <button
                type="button"
                className="prj-btn-outline"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                Annuler
              </button>
              <button
                type="button"
                className={decisionAction === 'APPROUVER' ? 'prj-btn-step-validate' : 'prj-btn-step-reject'}
                disabled={isSubmittingDecision}
                onClick={handleSubmitDecision}
              >
                {isSubmittingDecision
                  ? 'Traitement...'
                  : decisionAction === 'APPROUVER'
                  ? 'Confirmer la validation'
                  : 'Confirmer le rejet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
