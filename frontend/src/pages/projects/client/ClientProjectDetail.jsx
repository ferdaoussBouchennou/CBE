// src/pages/projects/client/ClientProjectDetail.jsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import api from '../../../api/axios';
import Icon from '../../../components/Icon';
import AvancementTab from './AvancementTab';
import TachesTab from './TachesTab';
import ReunionsTab from './ReunionsTab';
import MessagesTab from './MessagesTab';
import DocumentsTab from './DocumentsTab';

export default function ClientProjectDetail({
  project: initialProject,
  projectId: propProjectId,
  currentUser,
  onBack,
  onProjectUpdated,
  onNavigateToDemande,
}) {
  const [project, setProject] = useState(initialProject || null);
  const [loading, setLoading] = useState(!initialProject);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('avancement'); // avancement | taches | reunions | messages | documents

  // Decision Modal
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [selectedStepForDecision, setSelectedStepForDecision] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROUVER');
  const [decisionComment, setDecisionComment] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

  // Tab Data states
  const [meetings, setMeetings] = useState([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);

  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  const effectiveProjectId = initialProject?.id || propProjectId;

  // 1. Fetch full project
  const fetchProjectDetails = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoading(true);
      const res = await api.get(`/projects/${effectiveProjectId}`);
      if (res.data) {
        setProject(res.data);
        if (onProjectUpdated) onProjectUpdated(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement projet client:', err);
      if (!initialProject) {
        setError(err.response?.data?.error || 'Impossible de charger le projet.');
      }
    } finally {
      setLoading(false);
    }
  }, [effectiveProjectId, initialProject, onProjectUpdated]);

  useEffect(() => {
    fetchProjectDetails();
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
  const fetchMessages = useCallback(async () => {
    if (!effectiveProjectId) return;
    try {
      setLoadingMessages(true);
      const res = await api.get(`/messages/projet/${effectiveProjectId}`);
      const list = Array.isArray(res.data) ? res.data : [];
      setMessages(list);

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
  }, [effectiveProjectId, currentUser?.id]);

  useEffect(() => {
    fetchMeetings();
    fetchDocuments();
    fetchMessages();
  }, [fetchMeetings, fetchDocuments, fetchMessages]);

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
    if (decisionAction === 'REFUSER' && !decisionComment.trim()) {
      alert('Un motif est obligatoire pour refuser une étape.');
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
      alert(err.response?.data?.error || 'Erreur lors de la décision sur l’étape.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  // Tâche : Changement statut
  const handleUpdateTaskStatus = async (taskId, newStatus) => {
    try {
      await api.patch(`/projects/tasks/${taskId}/status`, { statut: newStatus });
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la mise à jour du statut.');
    }
  };

  // Tâche : Commentaire / Message
  const handleAddTaskComment = async (taskId, comment) => {
    try {
      await api.post(`/messages/projet/${effectiveProjectId}`, {
        contenu: `[Tâche] ${comment}`,
        tacheId: taskId,
      });
      await fetchMessages();
    } catch (err) {
      console.error(err);
    }
  };

  // Tâche : Attacher fichier
  const handleAttachTaskFile = async (taskId, file) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('projetId', effectiveProjectId);
      formData.append('tacheId', taskId);
      await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await fetchDocuments();
      alert('Fichier attaché avec succès à la tâche.');
    } catch (err) {
      alert('Erreur lors du dépôt du fichier sur la tâche.');
    }
  };

  // Réunion : Répondre
  const handleRespondMeeting = async (meetingId, reponse) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse });
      await fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible d’enregistrer votre réponse.');
    }
  };

  // Messages : Envoi
  const handleSendMessage = async (text) => {
    const res = await api.post(`/messages/projet/${effectiveProjectId}`, {
      contenu: text,
    });
    setMessages((prev) => [...prev, res.data]);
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
      alert('Erreur lors du téléchargement.');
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
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return { day: '--', month: '---' };
    return {
      day: d.getDate(),
      month: d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase(),
    };
  };

  // Données et calculs
  const isClosed =
    project?.statut === 'CLOTURE' ||
    project?.statut === 'TERMINE' ||
    project?.statut === 'Clôturé';

  // Récupération des étapes et tâches (issues de son espace)
  const clientVolet = (project?.volets || []).find((v) => v.type === 'CLIENT') || (project?.volets || [])[0];
  const allSteps = clientVolet?.etapes || (project?.volets || []).flatMap((v) => v.etapes || []);
  const allTasks = clientVolet?.taches || (project?.volets || []).flatMap((v) => v.taches || []);

  // Calcul cohérent de l'avancement
  const validatedStepsCount = allSteps.filter((s) => s.statut === 'VALIDEE').length;
  const globalProgress =
    allSteps.length > 0
      ? Math.round((validatedStepsCount / allSteps.length) * 100)
      : project?.avancement || 0;

  // Statut cohérent calculé
  // « Planifié » si aucune étape démarrée, « En cours » dès qu'une étape est lancée, « Clôturé » à la fin
  const computedStatus = useMemo(() => {
    if (isClosed) return 'Clôturé';
    if (validatedStepsCount === 0 && !allSteps.some((s) => s.statut === 'EN_COURS')) {
      return 'Planifié';
    }
    return 'En cours';
  }, [isClosed, validatedStepsCount, allSteps]);

  const pendingValidationsCount = allSteps.filter((s) => {
    const st = (s.statut || '').toUpperCase();
    if (st === 'VALIDEE' || st === 'REFUSEE') return false;
    const r = (s.roleAutorise || '').toUpperCase();
    const v = (s.validateur || '').toUpperCase();
    if (r.includes('DOUBLE') || v.includes('DOUBLE')) return !s.valideParTiers;
    return r.includes('CLIENT') || v.includes('CLIENT');
  }).length;

  const pendingTasksCount = allTasks.filter(
    (t) => t.statut === 'A_FAIRE' || t.statut === 'EN_COURS'
  ).length;

  const nextStep =
    allSteps.find((s) => s.statut === 'EN_COURS') ||
    allSteps.find((s) => s.statut === 'A_VENIR');

  const { day: dDay, month: dMonth } = fmtDayMonth(project?.dateEcheance);

  if (loading && !project) {
    return (
      <div className="p-12 text-center text-slate-500">
        <div className="text-sm font-semibold">Chargement des détails du projet...</div>
      </div>
    );
  }

  if ((error && !project) || (!loading && !project)) {
    return (
      <div className="p-8 text-center">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-sky-600 hover:underline mb-4 inline-block"
        >
          &larr; Retour à mes projets
        </button>
        <div className="text-rose-600 font-semibold">{error || 'Projet introuvable.'}</div>
      </div>
    );
  }

  const initialLetter = (project.nom?.[0] || 'P').toUpperCase();
  const clientName = project.clientNom || project.clientEntreprise || currentUser?.raisonSociale || 'Client CBE';
  const interlocuteurName = project.managerNom || 'Équipe CBE';

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* ── Fil d'ariane & Retour ── */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <button
          type="button"
          onClick={onBack}
          className="hover:text-sky-600 font-medium flex items-center gap-1 transition-colors"
        >
          <span>Mes Projets</span>
        </button>
        <span>&gt;</span>
        <span className="font-semibold text-slate-900 truncate max-w-xs">{project.nom}</span>
      </div>

      {/* ── 1. EN-TÊTE ── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-50 to-blue-100 border border-sky-200 text-sky-700 font-bold text-2xl flex items-center justify-center flex-shrink-0 shadow-inner">
            {initialLetter}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                {project.code || `PRJ-00${project.id}`}
              </span>
              <span className="text-slate-300">·</span>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  computedStatus === 'Clôturé'
                    ? 'bg-slate-100 text-slate-700'
                    : computedStatus === 'Planifié'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                ● {computedStatus}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 m-0 mt-0.5">{project.nom}</h1>
            <p className="text-xs text-slate-500 m-0 mt-1">
              {clientName} · <span className="text-slate-700 font-medium">Votre interlocuteur : {interlocuteurName}</span>
            </p>
          </div>
        </div>

        {/* Action Header : Envoyer un message */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs transition-colors flex items-center gap-2 shadow-sm"
          >
            <Icon name="chat" size={15} />
            <span>Envoyer un message</span>
          </button>
        </div>
      </div>

      {/* ── 2. ONGLETS DE NAVIGATION ── */}
      {/* Avancement | Réunions | Messages | Documents */}
      <nav className="flex items-center gap-1 border-b border-slate-200 bg-white px-2 rounded-t-xl pt-2">
        {[
          { id: 'avancement', label: 'Avancement' },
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
            className={`px-4 py-3 text-xs font-semibold rounded-t-lg transition-all relative flex items-center gap-2 ${
              activeTab === tab.id
                ? 'text-sky-600 border-b-2 border-sky-600 bg-sky-50/40'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge && (
              <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* ── CONTENU DES ONGLETS ── */}
      <div>
        {activeTab === 'avancement' && (
          <AvancementTab
            project={project}
            globalProgress={globalProgress}
            clientName={clientName}
            interlocuteurName={interlocuteurName}
            fmtDate={fmtDate}
            nextStep={nextStep}
            nextDeadlineDate={project.dateEcheance}
            dDay={dDay}
            dMonth={dMonth}
            steps={allSteps}
            pendingValidationsCount={pendingValidationsCount}
            isClosed={isClosed}
            onOpenDecision={handleOpenDecision}
            onRequestEvolution={
              onNavigateToDemande
                ? () => onNavigateToDemande(project.id)
                : null
            }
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
            isClosed={isClosed}
            currentUserId={currentUser?.id}
            onSendMessage={handleSendMessage}
          />
        )}

        {activeTab === 'documents' && (
          <DocumentsTab
            documents={documents}
            loading={loadingDocuments}
            isClosed={isClosed}
            onUploadDoc={handleUploadDocument}
            onDownloadDoc={handleDownloadDoc}
          />
        )}
      </div>

      {/* ── MODAL VALIDATION / REJET ÉTAPE ── */}
      {isDecisionModalOpen && selectedStepForDecision && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900 mb-2">
              {decisionAction === 'APPROUVER' ? 'Valider cette étape' : 'Refuser cette étape'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Étape concernée : <strong className="text-slate-800">{selectedStepForDecision.nom}</strong>
            </p>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Commentaire / Justification {decisionAction === 'REFUSER' && '*'}
              </label>
              <textarea
                rows={3}
                value={decisionComment}
                onChange={(e) => setDecisionComment(e.target.value)}
                placeholder={
                  decisionAction === 'APPROUVER'
                    ? 'Commentaire optionnel de validation...'
                    : 'Indiquez la raison du refus pour votre interlocuteur...'
                }
                className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setIsDecisionModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isSubmittingDecision}
                onClick={handleSubmitDecision}
                className={`px-4 py-2 text-xs font-semibold rounded-lg text-white shadow-sm transition-colors ${
                  decisionAction === 'APPROUVER'
                    ? 'bg-sky-600 hover:bg-sky-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isSubmittingDecision ? 'Enregistrement...' : 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
