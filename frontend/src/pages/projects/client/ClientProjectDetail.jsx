// src/pages/projects/client/ClientProjectDetail.jsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api from '../../../api/axios';
import Icon from '../../../components/Icon';
import AvancementTab from './AvancementTab';
import TachesTab from './TachesTab';
import { FileDropzone } from '../../../components/ui';
import ReunionsTab from './ReunionsTab';
import MessagesTab from './MessagesTab';
import DocumentsTab from './DocumentsTab';
import { getAllowedWorkflowActions } from '../../../utils/workflowActions';

export default function ClientProjectDetail({
  project: initialProject,
  projectId: propProjectId,
  currentUser,
  onBack,
  onProjectUpdated,
  onEvolutionCreated,
  initialTab = 'avancement',
}) {
  const [project, setProject] = useState(initialProject || null);
  const [loading, setLoading] = useState(!initialProject);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(initialTab); // avancement | taches | reunions | messages | documents

  // Decision Modal
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [selectedStepForDecision, setSelectedStepForDecision] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROUVER');
  const [decisionComment, setDecisionComment] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

  // Demande d'évolution (bloc compact dans le détail projet)
  const [isEvolutionOpen, setIsEvolutionOpen] = useState(false);
  const [evolutionForm, setEvolutionForm] = useState({ titre: '', description: '' });
  const [evolutionFile, setEvolutionFile] = useState(null);
  const [submittingEvolution, setSubmittingEvolution] = useState(false);
  const [evolutionError, setEvolutionError] = useState('');
  const [evolutionSuccess, setEvolutionSuccess] = useState(false);
  const [pendingEvolutionUpload, setPendingEvolutionUpload] = useState(null);

  // Tab Data states
  const [meetings, setMeetings] = useState([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);

  const [messages, setMessages] = useState([]);
  const messagesRef = useRef(messages);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  // Toast (retour d'action : erreurs et confirmations)
  const [toast, setToast] = useState(null); // { type: 'error' | 'success', message: string }

  const showToast = useCallback((message, type = 'error') => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const effectiveProjectId = initialProject?.id || propProjectId;
  const clientVoletId = useMemo(() =>
    (project?.volets || []).find((volet) => volet.type === 'CLIENT')?.id || null,
    [project?.volets]);

  // `onProjectUpdated` est conservé dans une ref pour ne pas casser la stabilité
  // de `fetchProjectDetails` (sinon le parent se re-rend, la callback change et
  // l'effet de chargement se redéclenche en boucle).
  const onProjectUpdatedRef = useRef(onProjectUpdated);
  useEffect(() => {
    onProjectUpdatedRef.current = onProjectUpdated;
  }, [onProjectUpdated]);

  // 1. Fetch full project
  const fetchProjectDetails = useCallback(async (silent = false) => {
    if (!effectiveProjectId) return;
    try {
      if (!silent) setLoading(true);
      const res = await api.get(`/projects/${effectiveProjectId}`);
      if (res.data) {
        setProject(res.data);
        if (onProjectUpdatedRef.current) onProjectUpdatedRef.current(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement projet client:', err);
      setError(err.response?.data?.error || 'Impossible de charger le projet.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [effectiveProjectId]);

  useEffect(() => {
    fetchProjectDetails();
  }, [fetchProjectDetails]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') fetchProjectDetails(true);
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [fetchProjectDetails]);

  // 2. Fetch Réunions
  const fetchMeetings = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingMeetings(true);
      const res = await api.get(`/reunions/projet/${effectiveProjectId}`);
      setMeetings(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement réunions:', err);
    } finally {
      setLoadingMeetings(false);
    }
  }, [effectiveProjectId]);

  // 3. Fetch Documents
  const fetchDocuments = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingDocuments(true);
      const res = await api.get(`/documents/projet/${effectiveProjectId}`);
      setDocuments(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement documents:', err);
    } finally {
      setLoadingDocuments(false);
    }
  }, [effectiveProjectId]);

  // 4. Fetch Messages
  const fetchMessages = useCallback(async (incremental = false) => {
    if (!effectiveProjectId) return;
    try {
      if (!incremental) setLoadingMessages(true);
      const lastId = incremental ? Math.max(0, ...messagesRef.current.filter((m) => Number.isFinite(Number(m.id))).map((m) => Number(m.id))) : null;
      const res = await api.get(`/messages/projet/${effectiveProjectId}`, { params: { ...(clientVoletId ? { voletId: clientVoletId } : {}), ...(lastId ? { apresId: lastId } : {}), marquerLu: activeTab === 'messages' && document.visibilityState === 'visible' } });
      const list = Array.isArray(res.data) ? res.data : [];
      if (incremental) setMessages((previous) => {
        const ids = new Set(previous.map((m) => String(m.id)));
        return [...previous, ...list.filter((m) => !ids.has(String(m.id)))];
      });
      else setMessages(list);

      // Calcul non-lus via localStorage
      const lastRead = localStorage.getItem(`cbe_proj_msg_read_${effectiveProjectId}`);
      if (!lastRead) {
        const otherMsgs = list.filter((m) => String(m.auteurId) !== String(currentUser?.id));
        setUnreadMessagesCount(otherMsgs.length);
      } else {
        const lastReadTime = new Date(lastRead).getTime();
        const unread = list.filter(
          (m) =>
            String(m.auteurId) !== String(currentUser?.id) &&
            new Date(m.createdAt).getTime() > lastReadTime
        ).length;
        setUnreadMessagesCount(unread);
      }
    } catch (err) {
      console.error('Erreur chargement messages:', err);
    } finally {
      setLoadingMessages(false);
    }
  }, [effectiveProjectId, clientVoletId, currentUser?.id, activeTab]);

  useEffect(() => {
    fetchMeetings();
    fetchDocuments();
    fetchMessages();
  }, [fetchMeetings, fetchDocuments, fetchMessages]);

  useEffect(() => {
    if (activeTab !== 'messages' || !effectiveProjectId) return undefined;
    const poll = () => { if (document.visibilityState === 'visible') fetchMessages(true); };
    const timer = window.setInterval(poll, 5000);
    const onVisibility = () => { if (document.visibilityState === 'visible') fetchMessages(true); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [activeTab, effectiveProjectId, fetchMessages]);

  // Marquage "lu" à l'ouverture de l'onglet Messages
  useEffect(() => {
    if (activeTab === 'messages' && effectiveProjectId) {
      localStorage.setItem(
        `cbe_proj_msg_read_${effectiveProjectId}`,
        new Date().toISOString()
      );
      setUnreadMessagesCount(0);
    }
  }, [activeTab, effectiveProjectId]);

  // Étape de décision
  const handleOpenDecision = (step, action) => {
    setSelectedStepForDecision(step);
    setDecisionAction(action);
    setDecisionComment('');
    setIsDecisionModalOpen(true);
  };

  const handleSubmitDecision = async () => {
    if (!selectedStepForDecision) return;
    if (['REFUSER', 'REJETER', 'DEMANDER_MODIFICATION'].includes(decisionAction) && !decisionComment.trim()) {
      showToast('Un motif est obligatoire pour cette décision.');
      return;
    }
    try {
      setIsSubmittingDecision(true);
      await api.patch(`/projects/steps/${selectedStepForDecision.id}/decision`, {
        action: decisionAction,
        commentaire: decisionComment.trim(),
      });
      setIsDecisionModalOpen(false);
      setSelectedStepForDecision(null);
      await fetchProjectDetails();
    } catch (err) {
      showToast(err.response?.data?.error || 'Erreur lors de la décision sur l’étape.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  // Demande d'évolution : envoi d'un bloc compact (type EVOLUTION + projet auto)
  const handleSubmitEvolution = async (e) => {
    e.preventDefault();
    if (!evolutionForm.titre.trim()) {
      setEvolutionError('Le titre est obligatoire.');
      return;
    }
    setEvolutionError('');
    setSubmittingEvolution(true);
    try {
      let demandeId = pendingEvolutionUpload?.demandeId;
      if (!demandeId) {
        const created = await api.post('/demandes', {
          titre: evolutionForm.titre.trim(),
          description: evolutionForm.description.trim() || null,
          type: 'EVOLUTION',
          projetId: effectiveProjectId,
        });
        demandeId = created.data?.id;
      }

      if (evolutionFile) {
        try {
          const formData = new FormData(); formData.append('file', evolutionFile);
          await api.post(`/demandes/${demandeId}/pieces-jointes`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          setPendingEvolutionUpload(null);
        } catch (uploadErr) {
          setPendingEvolutionUpload({ demandeId });
          setEvolutionError('Demande envoyée, mais le fichier n’a pas pu être joint. Vous pouvez réessayer.');
          return;
        }
      }

      setIsEvolutionOpen(false);
      setEvolutionForm({ titre: '', description: '' });
      setEvolutionFile(null);
      setEvolutionSuccess(true);
      if (onEvolutionCreated) onEvolutionCreated();
    } catch (err) {
      setEvolutionError(err.response?.data?.error || "Impossible d'envoyer la demande d'évolution.");
    } finally {
      setSubmittingEvolution(false);
    }
  };

  // Tâche : Changement statut (mise à jour optimiste + retour arrière si échec)
  const applyTaskStatusLocally = useCallback((taskId, statut) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        volets: (prev.volets || []).map((volet) => ({
          ...volet,
          taches: (volet.taches || []).map((t) =>
            t.id === taskId ? { ...t, statut } : t
          ),
        })),
      };
    });
  }, []);

  const handleUpdateTaskStatus = async (taskId, newStatus, previousStatus) => {
    applyTaskStatusLocally(taskId, newStatus);
    try {
      await api.patch(`/projects/tasks/${taskId}/status`, { statut: newStatus });
      await fetchProjectDetails();
    } catch (err) {
      // L'API a refusé : on revient à l'ancien statut et on informe l'utilisateur.
      applyTaskStatusLocally(taskId, previousStatus);
      showToast(
        err.response?.data?.error || 'Erreur lors de la mise à jour du statut.'
      );
    }
  };

  // Tâche : Commentaire / Message
  const handleAddTaskComment = async (taskId, comment) => {
    const response = await api.post(`/messages/projet/${effectiveProjectId}`, {
      contenu: `[Tâche] ${comment}`,
      tacheId: taskId,
      voletId: clientVoletId,
    });
    await fetchMessages();
    return response.data;
  };

  // Tâche : Attacher fichier
  const handleAttachTaskFile = async (taskId, file, commentId) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (commentId) formData.append('commentaireId', commentId);
      await api.post(`/taches/${taskId}/pieces-jointes`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      await fetchDocuments();
      await fetchProjectDetails();
      showToast('Fichier attaché avec succès à la tâche.', 'success');
      return true;
    } catch (err) {
      const message = err.response?.data?.error || "Le fichier n'a pas pu être joint. Vous pouvez réessayer.";
      showToast(message);
      throw err;
    }
  };

  // Réunion : Répondre
  const handleRespondMeeting = async (meetingId, reponse, motif = null) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse, motif });
      await fetchMeetings();
      return true;
    } catch (err) {
      showToast(err.response?.data?.error || 'Impossible d’enregistrer votre réponse.');
      return false;
    }
  };

  // Messages : Envoi
  const handleSendMessage = async (text) => {
    const temporaryId = `pending-${Date.now()}`;
    const optimistic = { id: temporaryId, contenu: text, auteurId: currentUser?.id, auteurNom: 'Vous', createdAt: new Date().toISOString() };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const res = await api.post(`/messages/projet/${effectiveProjectId}`, { contenu: text, voletId: clientVoletId });
      setMessages((prev) => {
        const withoutPending = prev.filter((m) => m.id !== temporaryId);
        return withoutPending.some((m) => String(m.id) === String(res.data.id)) ? withoutPending : [...withoutPending, res.data];
      });
      return res.data;
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m.id !== temporaryId));
      throw error;
    }
  };

  const handleEditMessage = async (messageId, contenu) => {
    const res = await api.put(`/messages/${messageId}`, { contenu });
    setMessages((prev) => prev.map((message) => message.id === messageId ? res.data : message));
  };

  const handleDeleteMessage = async (messageId) => {
    await api.delete(`/messages/${messageId}`);
    await fetchMessages();
  };

  // Documents : Téléversement
  const handleUploadDocument = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('projetId', effectiveProjectId);
    await api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    await fetchDocuments();
  };

  // Documents : Téléchargement
  const handleDownloadDoc = async (doc) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.nom || 'document');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Erreur lors du téléchargement.');
    }
  };

  // Format date court JJ/MM/AAAA
  const fmtDate = (dateStr) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${d.getFullYear()}`;
  };

  const fmtDayMonth = (dateStr) => {
    if (!dateStr) return { day: '--', month: '---' };
    const d = new Date(`${dateStr}T00:00:00`);
    if (isNaN(d.getTime())) return { day: '--', month: '---' };
    return {
      day: d.getDate(),
      month: d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase(),
    };
  };

  // Données et calculs
  const normProjectStatut = (project?.statut || '').toUpperCase();
  const isClosed = ['ARCHIVE', 'CLOTURE', 'TERMINE', 'ARCHIVÉ', 'CLÔTURÉ'].includes(normProjectStatut);
  const isPaused = normProjectStatut === 'EN_PAUSE';
  const isProjectLocked = isClosed || isPaused;

  // Récupération des étapes et tâches (issues de son espace)
  const clientVolet = (project?.volets || []).find((v) => v.type === 'CLIENT') || (project?.volets || [])[0];
  const isClientThreadClosed = isClosed || ['FERME', 'CLOTURE', 'ARCHIVE', 'CLOSED'].includes((clientVolet?.statut || '').toUpperCase());
  const allSteps = clientVolet?.etapes || (project?.volets || []).flatMap((v) => v.etapes || []);
  const allTasks = clientVolet?.taches || (project?.volets || []).flatMap((v) => v.taches || []);

  // Calcul cohérent de l'avancement
  const validatedStepsCount = allSteps.filter((s) => s.statut === 'VALIDEE').length;
  const globalProgress =
    allSteps.length > 0
      ? Math.round((validatedStepsCount / allSteps.length) * 100)
      : project?.avancement || 0;

  // Statut officiel du projet (parfaitement synchronisé avec l'espace Admin et Partenaire)
  const projectStatusDisplay = useMemo(() => {
    if (isPaused) return { label: 'En pause', cls: 'pause' };
    if (isClosed) return { label: 'Archivé', cls: 'cloture' };
    return { label: 'Actif', cls: 'encours' };
  }, [isPaused, isClosed]);

  // Seule l'étape active (première étape non clôturée) peut être validée par le
  // client : le compteur du bandeau doit donc refléter cette étape, pas toutes
  // les étapes à venir.
  const CLOSED_STEP_STATUTS = ['VALIDEE', 'APPROUVE', 'REFUSEE', 'REFUSE', 'REJETEE'];
  const currentStepIndex = allSteps.findIndex(
    (s) => !CLOSED_STEP_STATUTS.includes((s.statut || '').toUpperCase())
  );
  const pendingValidationsCount = (() => {
    if (currentStepIndex < 0 || isProjectLocked) return 0;
    const current = allSteps[currentStepIndex];
    if ((current.statut || '').toUpperCase() !== 'EN_ATTENTE_VALIDATION') return 0;
    const r = (current.roleAutorise || '').toUpperCase();
    const v = (current.validateur || '').toUpperCase();
    const isDouble = r.includes('DOUBLE') || v.includes('DOUBLE');
    const isClientTarget = r.includes('CLIENT') || v.includes('CLIENT') || isDouble;
    if (!isClientTarget) return 0;
    const allowed = getAllowedWorkflowActions(current);
    if (!allowed.has('APPROUVER') && !allowed.has('REJETER') && !allowed.has('DEMANDER_MODIFICATION')) return 0;
    if (isDouble && current.valideParTiers) return 0;
    return 1;
  })();

  const pendingTasksCount = allTasks.filter(
    (t) => t.statut === 'A_FAIRE' || t.statut === 'EN_COURS'
  ).length;

  const nextStep =
    allSteps.find((s) => s.statut === 'EN_COURS') ||
    allSteps.find((s) => s.statut === 'A_VENIR');

  const { day: dDay, month: dMonth } = fmtDayMonth(project?.dateFin);

  if (loading && !project) {
    return (
      <div className="client-loading-state">
        <div className="client-loading-spinner" />
        <span>Chargement des détails du projet...</span>
      </div>
    );
  }

  if ((error && !project) || (!loading && !project)) {
    return (
      <div className="client-card client-project-missing">
        <button
          type="button"
          onClick={onBack}
          className="client-crumb-link client-project-back"
        >
          ← Retour à mes projets
        </button>
        <div className="client-alert error">{error || 'Projet introuvable.'}</div>
      </div>
    );
  }

  const initialLetter = (project.nom?.[0] || 'P').toUpperCase();
  const clientName = project.clientNom || project.clientEntreprise || currentUser?.raisonSociale || 'Client CBE';
  const interlocuteurName = project.managerNom || 'Équipe CBE';

  const statusClass = projectStatusDisplay.cls;
  const statusLabel = projectStatusDisplay.label;

  return (
    <div className="client-stack">
      {/* ── 1. EN-TÊTE ── */}
      <div className="client-card client-detail-head">
        <div className="client-detail-identity">
          <div className="client-project-avatar">{initialLetter}</div>
          <div>
            <div className="client-project-code client-project-code-row">
              <span>{project.code || `PRJ-00${project.id}`}</span>
              <span className={`client-status-pill ${statusClass}`}>● {statusLabel}</span>
            </div>
            <h1 className="client-project-title">{project.nom}</h1>
            <p className="client-project-sub">
              {clientName} · <strong>Votre interlocuteur : {interlocuteurName}</strong>
            </p>
          </div>
        </div>

        {/* Action Header : Envoyer un message */}
        <div>
          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            className="client-btn-primary"
          >
            <Icon name="message" size={15} />
            <span>Envoyer un message</span>
          </button>
        </div>
      </div>

      {/* ── Bandeau projet en pause / archivé ── */}
      {isPaused && (
        <div className="client-alert warning" style={{ marginBottom: '12px', background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', padding: '12px 16px', borderRadius: '8px' }}>
          <span>⏸ <strong>Projet en pause :</strong> Les validations et modifications sont temporairement suspendues par l'équipe. Les échanges par message restent disponibles.</span>
        </div>
      )}
      {isClosed && (
        <div className="client-alert info" style={{ marginBottom: '12px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#334155', padding: '12px 16px', borderRadius: '8px' }}>
          <span>📁 <strong>Projet archivé :</strong> Ce projet est clôturé et conservé en lecture seule.</span>
        </div>
      )}

      {/* ── Bandeau succès (demande d'évolution transmise) ── */}
      {evolutionSuccess && (
        <div className="client-alert success client-alert-dismissible">
          <span>✓ Votre demande d'évolution a bien été transmise à votre équipe CBE. Elle apparaît dans « Mes demandes » au statut « En attente ».</span>
          <button
            type="button"
            onClick={() => setEvolutionSuccess(false)}
            className="client-alert-close"
            aria-label="Fermer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── 2. ONGLETS DE NAVIGATION ── */}
      {/* Avancement | Tâches | Réunions | Messages | Documents */}
      <nav className="client-tabs">
        {[
          { id: 'avancement', label: 'Avancement' },
          { id: 'taches', label: allTasks.length > 0 ? `Tâches (${allTasks.length})` : 'Tâches' },
          { id: 'reunions', label: 'Réunions' },
          {
            id: 'messages',
            label: 'Messages',
            badge: unreadMessagesCount > 0 ? unreadMessagesCount : null,
          },
          { id: 'documents', label: 'Documents' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`client-tab ${activeTab === tab.id ? 'active' : ''}`}
          >
            <span>{tab.label}</span>
            {tab.badge && <span className="client-tab-badge">{tab.badge}</span>}
          </button>
        ))}
      </nav>

      {/* ── CONTENU DES ONGLETS ── */}
      <div className="client-stack">
        {activeTab === 'avancement' && (
          <AvancementTab
            project={project}
            globalProgress={globalProgress}
            clientName={clientName}
            interlocuteurName={interlocuteurName}
            fmtDate={fmtDate}
            nextStep={nextStep}
            nextDeadlineDate={project.dateFin}
            dDay={dDay}
            dMonth={dMonth}
            steps={allSteps}
            workflowHistory={clientVolet?.workflowHistorique || []}
            pendingValidationsCount={pendingValidationsCount}
            pendingTasksCount={pendingTasksCount}
            isClosed={isClosed}
            onOpenDecision={handleOpenDecision}
            onRequestEvolution={() => {
              setEvolutionError('');
              setIsEvolutionOpen(true);
            }}
          />
        )}

        {activeTab === 'taches' && (
          <TachesTab
            tasks={allTasks}
            isClosed={isClosed}
            currentUserId={currentUser?.id}
            onUpdateStatus={handleUpdateTaskStatus}
            onAddComment={handleAddTaskComment}
            onAttachFile={handleAttachTaskFile}
            onError={showToast}
          />
        )}

        {activeTab === 'reunions' && (
          <ReunionsTab
            meetings={meetings}
            loading={loadingMeetings}
            isClosed={isClosed}
            currentUserId={currentUser?.id}
            onRespond={handleRespondMeeting}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesTab
            messages={messages}
            loading={loadingMessages}
            isClosed={isClientThreadClosed}
            currentUserId={currentUser?.id}
            onSendMessage={handleSendMessage}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            showToast={showToast}
          />
        )}

        {activeTab === 'documents' && (
          <DocumentsTab
            documents={documents}
            loading={loadingDocuments}
            isClosed={isClosed}
            onUploadDoc={handleUploadDocument}
            onDownloadDoc={handleDownloadDoc}
            onError={showToast}
          />
        )}
      </div>

      {/* ── MODAL VALIDATION / REJET ÉTAPE ── */}
      {isDecisionModalOpen && selectedStepForDecision && (
        <div className="client-modal-backdrop" onClick={() => setIsDecisionModalOpen(false)}>
          <div className="client-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="client-modal-header">
              <h3 className="client-modal-title">
                {decisionAction === 'APPROUVER' ? 'Valider cette étape' : decisionAction === 'DEMANDER_MODIFICATION' ? 'Demander une modification' : 'Refuser cette étape'}
              </h3>
              <button
                type="button"
                className="client-modal-close"
                aria-label="Fermer"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="client-modal-body">
              <p className="client-project-sub client-modal-project-line">
                Étape concernée : <strong>{selectedStepForDecision.nom}</strong>
              </p>

              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Commentaire / Justification {['REFUSER', 'REJETER', 'DEMANDER_MODIFICATION'].includes(decisionAction) && '*'}
                </label>
                <textarea
                  rows={3}
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                  placeholder={
                    decisionAction === 'APPROUVER'
                      ? 'Commentaire optionnel de validation...'
                      : decisionAction === 'DEMANDER_MODIFICATION'
                        ? 'Indiquez les corrections attendues...'
                        : 'Indiquez la raison du refus pour votre interlocuteur...'
                  }
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="client-modal-footer">
                <button
                  type="button"
                  onClick={() => setIsDecisionModalOpen(false)}
                  className="client-btn-secondary"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={isSubmittingDecision}
                  onClick={handleSubmitDecision}
                  className={`client-btn-primary${decisionAction === 'APPROUVER' ? '' : ' client-btn-danger'}`}
                >
                  {isSubmittingDecision ? 'Enregistrement...' : 'Confirmer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ── BLOC COMPACT : DEMANDER UNE ÉVOLUTION ── */}
      {isEvolutionOpen && (
        <div className="client-modal-backdrop" onClick={() => setIsEvolutionOpen(false)}>
          <div className="client-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="client-modal-header">
              <h3 className="client-modal-title">Demander une évolution sur ce projet</h3>
              <button
                type="button"
                className="client-modal-close"
                aria-label="Fermer"
                onClick={() => setIsEvolutionOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitEvolution}>
              <div className="client-modal-body">
                <p className="client-project-sub client-modal-project-line client-modal-project-line-spaced">
                  Projet concerné : <strong>{project?.nom}</strong>
                </p>

                {evolutionError && <div className="client-alert error">{evolutionError}</div>}

                <div className="client-form-field">
                  <label className="client-form-label">Titre *</label>
                  <input
                    type="text"
                    className="client-form-input"
                    placeholder="Ex : Ajouter une étape de validation juridique"
                    value={evolutionForm.titre}
                    onChange={(e) => setEvolutionForm({ ...evolutionForm, titre: e.target.value })}
                    required
                  />
                </div>

                <div className="client-form-field">
                  <label className="client-form-label">Description courte (optionnelle)</label>
                  <textarea
                    rows={3}
                    className="client-form-textarea"
                    placeholder="Précisez brièvement le besoin…"
                    value={evolutionForm.description}
                    onChange={(e) => setEvolutionForm({ ...evolutionForm, description: e.target.value })}
                  />
                </div>

                <div className="client-form-field">
                  <label className="client-form-label">Fichier (optionnel)</label>
                  <FileDropzone file={evolutionFile} onChange={setEvolutionFile} />
                </div>
              </div>

              <div className="client-modal-footer">
                <button
                  type="button"
                  className="client-btn-secondary"
                  onClick={() => setIsEvolutionOpen(false)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="client-btn-primary"
                  disabled={submittingEvolution || (pendingEvolutionUpload && !evolutionFile)}
                >
                  {submittingEvolution ? 'Envoi...' : pendingEvolutionUpload ? 'Réessayer le fichier' : 'Envoyer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TOAST (retour d'action) ── */}
      {toast && (
        <div className={`client-toast ${toast.type}`} role="status">
          <span className="client-toast-icon">
            <Icon name={toast.type === 'success' ? 'checkCircle' : 'alertCircle'} size={16} />
          </span>
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Fermer">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
