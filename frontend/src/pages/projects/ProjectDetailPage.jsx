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
  const [activeTab, setActiveTab] = useState('volet-client'); // 'overview' | 'volet-client' | 'volet-{id}' | 'tasks' | 'meetings' | 'documents' | 'history'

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

  const effectiveProjectId = initialProject?.id || propProjectId;

  // Fetch full project data from backend
  const fetchProjectDetails = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoading(true);
      const res = await api.get(`/projects/${effectiveProjectId}`);
      if (res.data) {
        setProject(res.data);
        if (onProjectUpdated) {
          onProjectUpdated(res.data);
        }
      }
    } catch (err) {
      console.error('Erreur chargement détails du projet:', err);
      setError('Impossible de charger les détails du projet.');
    } finally {
      setLoading(false);
    }
  }, [effectiveProjectId, onProjectUpdated]);

  useEffect(() => {
    fetchProjectDetails();
  }, [fetchProjectDetails]);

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

  if (error || !project) {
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
          <button type="button" className="prj-btn-outline" onClick={() => setActiveTab('overview')}>
            Vue globale
          </button>
          <button
            type="button"
            className="prj-btn-primary-action"
            onClick={() => setIsTaskModalOpen(true)}
          >
            <Icon name="plus" size={15} />
            <span>+ Ajouter une tâche</span>
          </button>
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

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          Historique
        </button>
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
                <button
                  type="button"
                  className="prj-btn-text-action"
                  onClick={() => setIsTaskModalOpen(true)}
                >
                  Modifier
                </button>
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
                        <div className={`prj-step-details ${isCurrent ? 'prj-step-current-row' : ''}`}>
                          <div style={{ flex: 1 }}>
                            <div className="prj-step-name">{step.nom}</div>
                            <div className="prj-step-subtext">
                              {isDone && (
                                <span style={{ color: '#10b981', fontWeight: 500 }}>
                                  ✓ Validée {step.decisionParNom ? `par ${step.decisionParNom}` : ''} {step.decisionAt ? `le ${new Date(step.decisionAt).toLocaleDateString('fr-FR')}` : ''}
                                </span>
                              )}
                              {isCurrent && (
                                <span>{step.conditionsPassage || `Responsable : ${step.roleAutorise || 'ENTREPRISE'}`}</span>
                              )}
                              {isRejected && (
                                <span style={{ color: '#ef4444' }}>
                                  Rejetée: {step.decisionCommentaire || 'Motif non précisé'}
                                </span>
                              )}
                              {isFuture && <span>À venir</span>}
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
                              {t.dateEcheance ? t.dateEcheance : "Aujourd'hui"}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`prj-task-status-pill ${
                            isDone ? 'cloture' : t.statut === 'EN_COURS' ? 'encours' : 'afaire'
                          }`}
                        >
                          <span style={{ fontSize: '9px', marginRight: '3px' }}>●</span>
                          <span>{isDone ? 'Clôturé' : t.statut === 'EN_COURS' ? 'En cours' : 'À faire'}</span>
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
                {activeVolet.type === 'PARTENAIRE'
                  ? "Les tâches, réunions, documents et décisions affichés ici ne sont jamais partagés avec l'autre volet."
                  : "Ce volet et ses documents sont strictement visibles par CBE et ce client. Aucun partenaire n'a accès à ces informations."}
              </p>
            </div>
          </div>
        </>
      )}

      {/* ── Tab: OVERVIEW (Vue d'ensemble) ─────────────────────── */}
      {activeTab === 'overview' && (
        <div className="prj-overview-grid">
          <div className="prj-detail-box">
            <div className="prj-detail-box-header">
              <h3 className="prj-detail-box-title">Détails généraux du projet</h3>
            </div>
            <table className="prj-info-table">
              <tbody>
                <tr>
                  <td>Code projet</td>
                  <td>{project.code || `PRJ-0${project.id}`}</td>
                </tr>
                <tr>
                  <td>Client titulaire</td>
                  <td>{clientName}</td>
                </tr>
                <tr>
                  <td>Manager en charge</td>
                  <td>{managerName} (CBE)</td>
                </tr>
                <tr>
                  <td>Statut actuel</td>
                  <td>
                    <span style={{ color: '#0284c7', fontWeight: 600 }}>{project.statut}</span>
                  </td>
                </tr>
                <tr>
                  <td>Date de début</td>
                  <td>{project.dateDebut || 'Non renseignée'}</td>
                </tr>
                <tr>
                  <td>Date d'échéance</td>
                  <td>{project.dateEcheance || 'Non renseignée'}</td>
                </tr>
                <tr>
                  <td>Description</td>
                  <td>{project.description || 'Aucune description disponible pour ce projet.'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="prj-detail-box">
            <div className="prj-detail-box-header">
              <h3 className="prj-detail-box-title">Volets configurés ({project.volets?.length || 1})</h3>
            </div>
            {project.volets?.map((v) => (
              <div key={v.id} className="prj-volet-summary-card">
                <div className="prj-volet-summary-header">
                  <h4>{v.type === 'CLIENT' ? 'Volet Client' : `Volet Partenaire : ${v.partenaireNom || v.partenaireId}`}</h4>
                  <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 600 }}>{v.statut}</span>
                </div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  {v.taches?.length || 0} tâches · {v.etapes?.length || 0} étapes de workflow
                </div>
              </div>
            ))}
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
            <h3 className="prj-detail-box-title">Réunions de coordination</h3>
            <button type="button" className="prj-btn-outline">
              + Planifier une réunion
            </button>
          </div>
          <div className="prj-empty-list">
            Aucune réunion programmée pour le moment.
          </div>
        </div>
      )}

      {/* ── Tab: DOCUMENTS ─────────────────────────────────────── */}
      {activeTab === 'documents' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Documents du projet</h3>
            <button type="button" className="prj-btn-primary-action">
              + Déposer un document
            </button>
          </div>
          <div className="prj-empty-list">
            Zone de dépôt sécurisée. Les documents déposés sur ce volet bénéficient du cloisonnement étanche.
          </div>
        </div>
      )}

      {/* ── Tab: HISTORY (Historique) ──────────────────────────── */}
      {activeTab === 'history' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <h3 className="prj-detail-box-title">Journal d'audit et historique du workflow</h3>
          </div>
          <div className="prj-empty-list">
            Traçabilité des validations, rejets et franchissements d'étapes (RG-20).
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
