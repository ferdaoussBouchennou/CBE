// src/pages/projects/ProjectDetailPage.jsx
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import TaskAttachments from '../../components/ui/TaskAttachments';
import MeetingForm from '../../components/MeetingForm';
import DocumentFilters from '../../components/ui/DocumentFilters';
import { createDocumentPreview, isDocumentPreviewable } from '../../components/ui/documentPreview';
import { Button, FileDropzone, Tabs } from '../../components/ui';
import WorkflowModelCreateModal from '../../components/ui/WorkflowModelCreateModal';
import MeetingCardSummary from '../../components/MeetingCardSummary';
import MeetingsCompactList from '../../components/MeetingsCompactList';
import MeetingMinutesFiles from '../../components/MeetingMinutesFiles';
import { getMeetingEndDate, isMeetingPlanned, parseMeetingDate } from '../../utils/meetings';
import { getAllowedWorkflowActions } from '../../utils/workflowActions';
import MeetingResponseActions from '../../components/MeetingResponseActions';
import MessagesVoletPanel from '../messages/MessagesVoletPanel';
import ProjectLifecyclePanel from './ProjectLifecyclePanel';
import './ProjectDetail.css';

function projectStatusLabel(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'EN_PAUSE') return 'En pause';
  if (s === 'ARCHIVE' || s === 'CLOTURE' || s === 'TERMINE') return 'Archivé';
  return 'Actif';
}

function getUniqueManagerNames(project) {
  const names = Array.isArray(project?.managers) ? project.managers : [];
  const ids = Array.isArray(project?.managerIds) ? project.managerIds : [];
  if (ids.length) {
    const seen = new Set();
    return ids.reduce((unique, id, index) => {
      const key = String(id);
      if (!seen.has(key)) {
        seen.add(key);
        if (names[index]) unique.push(names[index]);
      }
      return unique;
    }, []);
  }
  const fallback = names.length ? names : (project?.managerNom ? [project.managerNom] : []);
  return [...new Map(fallback.filter(Boolean).map((name) => [String(name).trim().toLocaleLowerCase('fr'), name])).values()];
}

function sujetStatusMeta(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'A_VENIR') return { label: 'À venir', cls: 'attente', iconName: 'clock' };
  if (s === 'EN_ATTENTE_VALIDATION') return { label: 'En attente', cls: 'attente', iconName: 'clock' };
  if (s === 'VALIDEE' || s === 'APPROUVE') return { label: 'Validé', cls: 'approuve', iconName: 'checkCircle' };
  if (s === 'REFUSEE' || s === 'REFUSE') return { label: 'Refusé', cls: 'refuse', iconName: 'xCircle' };
  if (s === 'EN_REVISION') return { label: 'Rejetée · correction requise', cls: 'revision', iconName: 'refresh' };
  return { label: 'En cours', cls: 'encours', iconName: 'alertCircle' };
}

function formatFilDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ── Choix horaires à la minute ───────────────────────────────────
const TIME_SLOTS = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m++) {
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    TIME_SLOTS.push(`${hh}:${mm}`);
  }
}

function getLocalTodayYmd() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getNextAvailableStart() {
  const now = new Date();
  const next = new Date(now);
  next.setSeconds(0, 0);
  if (next <= now) next.setMinutes(next.getMinutes() + 1);
  const hh = String(next.getHours()).padStart(2, '0');
  const mm = String(next.getMinutes()).padStart(2, '0');
  return { date: formatYmd(next), time: `${hh}:${mm}` };
}

function isSlotPast(slotTime, dateStr) {
  if (!slotTime || !dateStr) return false;
  const today = getLocalTodayYmd();
  if (dateStr < today) return true;
  if (dateStr > today) return false;

  const now = new Date();
  now.setSeconds(0, 0);
  const [h, m] = slotTime.split(':').map(Number);
  const slotDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);
  return slotDate < now;
}

function isEndSlotDisabled(endSlotTime, startDateStr, endDateStr, startTime) {
  if (!endSlotTime || !startDateStr || !endDateStr) return false;
  if (endDateStr < startDateStr) return true;
  if (endDateStr === startDateStr && startTime) {
    return endSlotTime <= startTime;
  }
  return false;
}

function formatYmd(d, timeZone) {
  if (!d) return '';
  if (timeZone) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(d).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatHhMm(d, timeZone) {
  if (!d) return '';
  if (timeZone) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(d).map((part) => [part.type, part.value]));
    return `${parts.hour}:${parts.minute}`;
  }
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export default function ProjectDetailPage({
  project: initialProject,
  projectId: propProjectId,
  onBack,
  onProjectUpdated,
  currentUser,
  initialTab,
  initialMeetingId,
  embeddedInShell = false,
}) {
  const canSeeProjectHistory = ['ADMIN', 'MANAGER'].includes(
    (currentUser?.profil || '').toUpperCase()
  );
  const userRole = (currentUser?.role || '').toUpperCase();
  const userProfil = (currentUser?.profil || '').toUpperCase();
  const isClient = userRole === 'CLIENT';
  const isPartenaire = userRole === 'PARTENAIRE';
  const isEntreprise = ['ENTREPRISE', 'ADMIN', 'MANAGER'].includes(userRole) || ['ADMIN', 'MANAGER'].includes(userProfil);
  const isAdminUser = userRole === 'ENTREPRISE' && userProfil === 'ADMIN';

  function canUserValidate(step) {
    if (!step) return false;
    const r = (step.roleAutorise || '').toUpperCase();
    if (r === 'ENTREPRISE') return isEntreprise;
    if (r === 'CLIENT') return isClient;
    if (r === 'PARTENAIRE') return isPartenaire;
    if (r === 'DOUBLE_VALIDATION') {
      if (isEntreprise) return !step.valideParEntreprise;
      if (isClient || isPartenaire) return !step.valideParTiers;
    }
    return isEntreprise; // défaut
  }
  const defaultTab = isClient ? 'volet-client' : 'overview';

  const [project, setProject] = useState(initialProject || null);
  const [loading, setLoading] = useState(!initialProject);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(initialTab || defaultTab); // 'overview' | 'volet-client' | 'volet-{id}' | 'meetings' | 'taches' | 'messages' | 'documents' | 'history'
  const [messagesVoletId, setMessagesVoletId] = useState(null);

  // Modals state
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [selectedStepForDecision, setSelectedStepForDecision] = useState(null);
  const [decisionAction, setDecisionAction] = useState('APPROUVER');
  const [decisionComment, setDecisionComment] = useState('');
  const [targetStepIdForRenvoi, setTargetStepIdForRenvoi] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [selectedSujetId, setSelectedSujetId] = useState(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [isSujetModalOpen, setIsSujetModalOpen] = useState(false);
  const [newSujetNom, setNewSujetNom] = useState('');
  const [newSujetDescription, setNewSujetDescription] = useState('');
  const [newSujetRole, setNewSujetRole] = useState('CLIENT');
  const [isSubmittingSujet, setIsSubmittingSujet] = useState(false);
  const [isUpdatingProjectStatus, setIsUpdatingProjectStatus] = useState(false);
  const [availableManagers, setAvailableManagers] = useState([]);
  const [availablePartners, setAvailablePartners] = useState([]);
  const [assignmentOptionsError, setAssignmentOptionsError] = useState('');
  const [assignmentManagerIds, setAssignmentManagerIds] = useState([]);
  const [assignmentPartnerIds, setAssignmentPartnerIds] = useState([]);
  const [isUpdatingAssignments, setIsUpdatingAssignments] = useState(false);
  const [assignmentMessage, setAssignmentMessage] = useState('');
  const [assignmentMessageType, setAssignmentMessageType] = useState('success');
  const [partnerChangeVolet, setPartnerChangeVolet] = useState(null);
  const [partnerChangeId, setPartnerChangeId] = useState('');
  const [partnerChangeReason, setPartnerChangeReason] = useState('');
  const [partnerChangeWorkflowModelId, setPartnerChangeWorkflowModelId] = useState('');
  const [isWorkflowCreateModalOpen, setIsWorkflowCreateModalOpen] = useState(false);
  const [workflowCreateTarget, setWorkflowCreateTarget] = useState('activeVolet');
  const [partnerChangeTasks, setPartnerChangeTasks] = useState('REAFFECTER');
  const [partnerChangeStep, setPartnerChangeStep] = useState(1);
  const [partnerChangeConfirmed, setPartnerChangeConfirmed] = useState(false);
  const [partnerChangeBusy, setPartnerChangeBusy] = useState(false);
  const [partnerChangeError, setPartnerChangeError] = useState('');
  const partnerChangeDialogRef = useRef(null);
  const [workflowModels, setWorkflowModels] = useState([]);
  const [workflowModelId, setWorkflowModelId] = useState('');
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const [editingWorkflowStepId, setEditingWorkflowStepId] = useState(null);
  const [newSujetOrder, setNewSujetOrder] = useState('');

  useEffect(() => {
    if (!partnerChangeVolet) return undefined;
    const previousFocus = document.activeElement;
    const dialog = partnerChangeDialogRef.current;
    dialog?.querySelector('select, textarea, button')?.focus();
    const onKeyDown = (event) => {
      if (event.target.closest?.('[role="dialog"]') !== dialog) return;
      if (event.key === 'Escape') { event.preventDefault(); setPartnerChangeVolet(null); return; }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')];
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); previousFocus?.focus?.(); };
  }, [partnerChangeVolet]);


  // Meetings state
  const [meetings, setMeetings] = useState([]);
  const [loadingMeetings, setLoadingMeetings] = useState(false);
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [editingMeetingId, setEditingMeetingId] = useState(null);
  const [meetingFilterVolet, setMeetingFilterVolet] = useState('ALL');
  const [meetingFilterStatut, setMeetingFilterStatut] = useState('ALL');
  const [meetingFilterType, setMeetingFilterType] = useState('ALL');
  const [meetingFilterPeriode, setMeetingFilterPeriode] = useState('ALL'); // ALL, UPCOMING, PAST
  const [meetingSort, setMeetingSort] = useState('CREATED_DESC');
  const [recentlyCreatedMeetingId, setRecentlyCreatedMeetingId] = useState(null);
  const [highlightedMeetingId, setHighlightedMeetingId] = useState(null);
  const [expandedMeetingId, setExpandedMeetingId] = useState(initialMeetingId || null);
  const [compteRenduDrafts, setCompteRenduDrafts] = useState({});
  const [savingCompteRendu, setSavingCompteRendu] = useState(false);

  const initialMeetingForm = {
    voletId: '',
    titre: '',
    description: '',
    startDate: '',
    startTime: '',
    endDate: '',
    endTime: '',
    type: 'EN_LIGNE', // EN_LIGNE or PRESENTIEL
    lienVisio: '',
    lieuNom: '',
    lieuAdresse: '',
    lieuVille: '',
    lieuComplement: '',
    lieuLatitude: null,
    lieuLongitude: null,
    rappelMinutes: 60,
    participantIds: []
  };
  const [newMeetingData, setNewMeetingData] = useState(initialMeetingForm);
  const [dateTimeWarning, setDateTimeWarning] = useState('');
  const [isMeetingOngoing, setIsMeetingOngoing] = useState(false);
  const [isSubmittingMeeting, setIsSubmittingMeeting] = useState(false);
  const [cancellingMeetingId, setCancellingMeetingId] = useState(null);
  const [cancellationReason, setCancellationReason] = useState('');

  // Documents state
  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [documentTotal, setDocumentTotal] = useState(0);
  const [documentError, setDocumentError] = useState('');
  const [documentPreview, setDocumentPreview] = useState(null);
  const [documentFilters, setDocumentFilters] = useState({ q: '', projetId: '', du: '', au: '', origine: '', tacheId: '', deposePar: '', type: '', size: '', sujetId: '', tri: 'RECENT', page: 0 });
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [selectedDocFile, setSelectedDocFile] = useState(null);
  const [docVoletId, setDocVoletId] = useState('');
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // History state
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Tasks state (création par l'entreprise : Admin et Manager assigné)
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskFilter, setTaskFilter] = useState('TOUTES');
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);
  const [taskAttachmentError, setTaskAttachmentError] = useState('');
  const [pendingTaskAttachment, setPendingTaskAttachment] = useState(null);
  const [taskTransition, setTaskTransition] = useState(null);
  const [taskTransitionReason, setTaskTransitionReason] = useState('');
  const [taskTransitionError, setTaskTransitionError] = useState('');
  const [taskStatusError, setTaskStatusError] = useState('');
  const [taskForm, setTaskForm] = useState({
    voletId: '',
    titre: '',
    description: '',
    dateEcheance: '',
    priorite: 'NORMALE',
    file: null
  });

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

  const refreshProjectAfterClosure = async () => {
    if (!effectiveProjectId) return;
    const response = await api.get(`/projects/${effectiveProjectId}`);
    if (response.data) {
      setProject(response.data);
      onProjectUpdated?.(response.data);
    }
  };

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
      setDocumentError('');
      const params = { ...documentFilters, projetId: effectiveProjectId, page: documentFilters.page, taille: 20 }; delete params.size;
      if (documentFilters.size === 'LT1') params.tailleMax = 1024 * 1024 - 1;
      if (documentFilters.size === '1_5') { params.tailleMin = 1024 * 1024; params.tailleMax = 5 * 1024 * 1024; }
      if (documentFilters.size === 'GT5') params.tailleMin = 5 * 1024 * 1024 + 1;
      Object.keys(params).forEach(key => { if (params[key] === '' || params[key] == null) delete params[key] });
      const res = await api.get('/documents', { params });
      setDocuments(Array.isArray(res.data?.items) ? res.data.items : []); setDocumentTotal(Number(res.data?.total) || 0);
    } catch (err) {
      setDocumentError(err.response?.data?.error || 'Impossible de charger les documents.');
    } finally {
      setLoadingDocuments(false);
    }
  }, [effectiveProjectId, documentFilters]);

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

  const fetchTasks = useCallback(async () => {
    if (!effectiveProjectId || !project?.volets?.length) return;
    try {
      setLoadingTasks(true);
      const scopedVolets = isPartenaire
        ? project.volets.filter((volet) => String(volet.partenaireId || volet.partenaire?.id) === String(currentUser?.id))
        : project.volets;
      const results = await Promise.all(
        scopedVolets.map((v) =>
          api
            .get(`/projects/${effectiveProjectId}/volets/${v.id}/tasks`)
            .then((r) => ({ volet: v, items: r.data || [] }))
            .catch(() => ({ volet: v, items: [] }))
        )
      );
      const merged = results.flatMap(({ volet, items }) =>
        items.map((t) => ({
          ...t,
          voletId: t.voletId || volet.id,
          voletNom: volet.type === 'CLIENT' ? 'Client' : (volet.partenaireNom || 'Partenaire'),
          voletType: volet.type
        }))
      );
      merged.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      setTasks(merged);
    } catch (err) {
      console.error('Erreur chargement tâches:', err);
    } finally {
      setLoadingTasks(false);
    }
  }, [effectiveProjectId, project, isPartenaire, currentUser?.id]);

  useEffect(() => {
    if (activeTab === 'meetings') fetchMeetings();
    if (activeTab === 'documents') fetchDocuments();
    if (activeTab === 'history') fetchHistory();
    if (activeTab === 'taches') fetchTasks();
  }, [activeTab, fetchMeetings, fetchDocuments, fetchHistory, fetchTasks]);

  const resetTaskForm = () => {
    setTaskForm({
      voletId: '',
      titre: '',
      description: '',
      dateEcheance: '',
      priorite: 'NORMALE',
      file: null
    });
  };

  const openTaskModal = () => {
    const clientVolet = project?.volets?.find((v) => v.type === 'CLIENT') || null;
    setTaskForm((prev) => ({ ...prev, voletId: clientVolet ? String(clientVolet.id) : '' }));
    setIsTaskModalOpen(true);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    const voletId = taskForm.voletId;
    if (!voletId || !taskForm.titre.trim()) return;
    try {
      setIsSubmittingTask(true);
      setTaskAttachmentError('');
      if (pendingTaskAttachment) {
        const retry = new FormData(); retry.append('file', pendingTaskAttachment.file);
        await api.post(`/taches/${pendingTaskAttachment.taskId}/pieces-jointes`, retry, { headers: { 'Content-Type': 'multipart/form-data' } });
        setPendingTaskAttachment(null); setIsTaskModalOpen(false); resetTaskForm(); fetchTasks(); fetchDocuments(); return;
      }
      const created = await api.post(`/projects/${effectiveProjectId}/volets/${voletId}/tasks`, {
        titre: taskForm.titre.trim(),
        description: taskForm.description ? taskForm.description.trim() : null,
        dateEcheance: taskForm.dateEcheance || null,
        priorite: taskForm.priorite,
        statut: 'A_FAIRE'
      });
      if (taskForm.file) {
        const form = new FormData();
        form.append('file', taskForm.file);
        try { await api.post(`/taches/${created.data.id}/pieces-jointes`, form, { headers: { 'Content-Type': 'multipart/form-data' } }); }
        catch (uploadError) {
          setPendingTaskAttachment({ taskId: created.data.id, file: taskForm.file });
          setTaskAttachmentError(uploadError.response?.data?.error || "La tâche a été créée, mais le fichier n'a pas pu être joint. Vous pouvez réessayer.");
          fetchTasks(); return;
        }
      }
      setIsTaskModalOpen(false);
      resetTaskForm();
      fetchTasks();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la création de la tâche.');
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleUpdateTaskStatus = async (taskId, statut) => {
    const previous = tasks.find((task) => String(task.id) === String(taskId))?.statut;
    setTasks((items) => items.map((task) => String(task.id) === String(taskId) ? { ...task, statut } : task));
    try {
      await api.patch(`/projects/tasks/${taskId}/status`, { statut });
      fetchTasks();
    } catch (err) {
      setTasks((items) => items.map((task) => String(task.id) === String(taskId) ? { ...task, statut: previous } : task));
      setTaskStatusError(err.response?.data?.error || 'Erreur lors de la mise à jour du statut.');
    }
  };

  const submitTaskTransition = async () => {
    if (!taskTransition) return;
    try {
      await api.post(`/projects/tasks/${taskTransition.id}/manager-transition`, {
        statut: taskTransition.statut,
        motif: taskTransitionReason.trim() || null,
      });
      setTaskTransition(null);
      setTaskTransitionReason('');
      setTaskTransitionError('');
      fetchTasks();
    } catch (err) {
      setTaskTransitionError(err.response?.data?.error || 'Impossible de modifier cette tâche.');
    }
  };

  const handleOpenCreateMeeting = () => {
    setEditingMeetingId(null);
    setIsMeetingOngoing(false);
    setDateTimeWarning('');
    const nextStart = getNextAvailableStart();
    const endDate = new Date(`${nextStart.date}T${nextStart.time}:00`);
    endDate.setHours(endDate.getHours() + 1);
    const nextEndSlot = `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`;

    const defaultVoletId = isPartenaire
      ? (project?.volets || []).find((volet) => volet.type === 'PARTENAIRE')?.id || ''
      : voletClient ? voletClient.id : (project?.volets?.[0]?.id || '');
    setNewMeetingData({
      ...initialMeetingForm,
      voletId: defaultVoletId,
      startDate: nextStart.date,
      startTime: nextStart.time,
      endDate: formatYmd(endDate),
      endTime: nextEndSlot,
      type: 'EN_LIGNE'
    });
    setIsMeetingModalOpen(true);
  };

  const handleOpenEditMeeting = (m) => {
    setEditingMeetingId(m.id);
    setDateTimeWarning('');
    const dDebut = m.dateDebut ? parseMeetingDate(m.dateDebut, m.timeZone) : null;
    const dFin = m.dateFin ? parseMeetingDate(m.dateFin, m.timeZone) : null;

    const isOngoing = dDebut && dDebut <= new Date();
    setIsMeetingOngoing(Boolean(isOngoing));

    const startDateStr = dDebut ? formatYmd(dDebut, m.timeZone) : '';
    const startTimeStr = dDebut ? formatHhMm(dDebut, m.timeZone) : '';
    const endDateStr = dFin ? formatYmd(dFin, m.timeZone) : '';
    const endTimeStr = dFin ? formatHhMm(dFin, m.timeZone) : '';

    setNewMeetingData({
      voletId: m.voletId || '',
      titre: m.titre || '',
      description: m.description || '',
      startDate: startDateStr,
      startTime: startTimeStr,
      endDate: endDateStr,
      endTime: endTimeStr,
      type: (m.type || '').toUpperCase() === 'PRESENTIEL' ? 'PRESENTIEL' : 'EN_LIGNE',
      lienVisio: m.lienVisio || '',
      lieuNom: m.lieuNom || '',
      lieuAdresse: m.lieuAdresse || '',
      lieuVille: m.lieuVille || '',
      lieuComplement: m.lieuComplement || '',
      lieuLatitude: m.lieuLatitude ?? null,
      lieuLongitude: m.lieuLongitude ?? null,
      rappelMinutes: m.rappelMinutes || 60,
      participantIds: (m.participants || []).map((p) => p.userId)
    });
    setIsMeetingModalOpen(true);
  };

  const handleSaveMeeting = async (e) => {
    e.preventDefault();
    if (!newMeetingData.titre.trim() || !newMeetingData.startDate || !newMeetingData.startTime) {
      alert('Le titre, la date et l\'heure de début sont obligatoires.');
      return;
    }

    const startIso = `${newMeetingData.startDate}T${newMeetingData.startTime}:00`;
    const now = new Date();
    now.setSeconds(0, 0);
    const startDateTime = new Date(startIso);
    startDateTime.setSeconds(0, 0);

    if (!isMeetingOngoing && startDateTime < now) {
      alert("L'heure de début est déjà passée");
      return;
    }

    let endIso = null;
    if (newMeetingData.endDate && newMeetingData.endTime) {
      endIso = `${newMeetingData.endDate}T${newMeetingData.endTime}:00`;
      if (new Date(endIso) <= new Date(startIso)) {
        alert("L'heure de fin doit être postérieure à l'heure de début.");
        return;
      }
    }

    if (newMeetingData.type === 'EN_LIGNE') {
      if (!newMeetingData.lienVisio || !newMeetingData.lienVisio.trim()) {
        alert('Le lien de réunion (Meet, Teams, Zoom...) est obligatoire pour une réunion en ligne.');
        return;
      }
    } else {
      if (!newMeetingData.lieuNom?.trim() || !newMeetingData.lieuAdresse?.trim() || !newMeetingData.lieuVille?.trim()) {
        alert('Pour une réunion en présentiel, le nom du lieu, l\'adresse et la ville sont obligatoires.');
        return;
      }
    }

    try {
      setIsSubmittingMeeting(true);
      const payload = {
        projetId: Number(effectiveProjectId),
        voletId: newMeetingData.voletId ? Number(newMeetingData.voletId) : null,
        titre: newMeetingData.titre.trim(),
        description: newMeetingData.description?.trim() || null,
        dateDebut: startIso,
        dateFin: endIso,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Casablanca',
        timeZoneOffsetMinutes: new Date().getTimezoneOffset(),
        type: newMeetingData.type,
        lienVisio: newMeetingData.type === 'EN_LIGNE' ? newMeetingData.lienVisio.trim() : null,
        lieuNom: newMeetingData.type === 'PRESENTIEL' ? newMeetingData.lieuNom.trim() : null,
        lieuAdresse: newMeetingData.type === 'PRESENTIEL' ? newMeetingData.lieuAdresse.trim() : null,
        lieuVille: newMeetingData.type === 'PRESENTIEL' ? newMeetingData.lieuVille.trim() : null,
        lieuComplement: (newMeetingData.type === 'PRESENTIEL' && newMeetingData.lieuComplement?.trim()) ? newMeetingData.lieuComplement.trim() : null,
        lieuLatitude: newMeetingData.type === 'PRESENTIEL' ? newMeetingData.lieuLatitude : null,
        lieuLongitude: newMeetingData.type === 'PRESENTIEL' ? newMeetingData.lieuLongitude : null,
        rappelMinutes: Number(newMeetingData.rappelMinutes) || 60,
        participantIds: newMeetingData.participantIds
      };

      let response;
      if (editingMeetingId) {
        response = await api.put(`/reunions/${editingMeetingId}`, payload);
        setMeetings((current) => current.map((meeting) => meeting.id === editingMeetingId ? response.data : meeting));
      } else {
        response = await api.post('/reunions', payload);
        setMeetings((current) => [response.data, ...current.filter((meeting) => meeting.id !== response.data.id)]);
        setRecentlyCreatedMeetingId(response.data.id);
        setHighlightedMeetingId(response.data.id);
        window.setTimeout(() => setHighlightedMeetingId((id) => id === response.data.id ? null : id), 5000);
      }

      setIsMeetingModalOpen(false);
      setEditingMeetingId(null);
      setNewMeetingData(initialMeetingForm);
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de l\'enregistrement de la réunion.');
    } finally {
      setIsSubmittingMeeting(false);
    }
  };

  const handleSaveCompteRendu = async (meetingId) => {
    const text = compteRenduDrafts[meetingId];
    if (text === undefined) return;
    try {
      setSavingCompteRendu(true);
      await api.put(`/reunions/${meetingId}`, { compteRendu: text.trim() });
      fetchMeetings();
      alert('Compte-rendu enregistré avec succès.');
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de l\'enregistrement du compte-rendu.');
    } finally {
      setSavingCompteRendu(false);
    }
  };

  const handleRespondMeeting = async (meetingId, reponse, motif = null) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse, motif });
      fetchMeetings();
      return true;
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la réponse.');
      return false;
    }
  };

  const handleDeleteMeeting = async (e) => {
    e.preventDefault();
    if (!cancellingMeetingId || !cancellationReason.trim()) return;
    try {
      await api.patch(`/reunions/${cancellingMeetingId}/annuler`, { motif: cancellationReason.trim() });
      setCancellingMeetingId(null);
      setCancellationReason('');
      fetchMeetings();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de l\'annulation.');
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
      const res = doc.resourceType === 'DEMANDE'
        ? await api.get(`/demandes/${doc.demandeId}/pieces-jointes/${doc.pieceJointeId}/telechargement`, { responseType: 'blob' })
        : await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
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

  const previewDocument = async (doc) => { if (!isDocumentPreviewable(doc)) return; try { const response = doc.resourceType === 'DEMANDE' ? await api.get(`/demandes/${doc.demandeId}/pieces-jointes/${doc.pieceJointeId}/telechargement`, { responseType: 'blob' }) : await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' }); const preview = await createDocumentPreview(response.data, doc); setDocumentError(''); setDocumentPreview({ ...preview, name: doc.nom }) } catch { setDocumentError('Aperçu indisponible pour ce fichier.') } };
  const closePreview = () => { if (documentPreview?.url) URL.revokeObjectURL(documentPreview.url); setDocumentPreview(null) };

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
    return project.volets.filter((v) => v.type === 'PARTENAIRE'
      && (v.statut || '').toUpperCase() === 'ACTIF'
      && (!isPartenaire || String(v.partenaireId || v.partenaire?.id) === String(currentUser?.id)));
  }, [project, isPartenaire, currentUser?.id]);

  // Volet courant de l'onglet Messages (par défaut : volet client)
  const messagesVolet = useMemo(() => {
    const all = isPartenaire ? voletsPartenaire : (project?.volets || []);
    if (messagesVoletId != null) {
      return all.find((v) => v.id === messagesVoletId) || (isPartenaire ? voletsPartenaire[0] || null : voletClient);
    }
    return isPartenaire ? voletsPartenaire[0] || null : voletClient;
  }, [project, messagesVoletId, voletClient, isPartenaire, voletsPartenaire]);

  // Current active volet based on tab
  const activeVolet = useMemo(() => {
    if (activeTab === 'volet-client') return voletClient;
    if (activeTab === 'volet-partenaire') return voletsPartenaire[0] || null;
    if (activeTab.startsWith('volet-partenaire-')) {
      const pId = parseInt(activeTab.replace('volet-partenaire-', ''), 10);
      return voletsPartenaire.find((v) => v.id === pId) || voletsPartenaire[0] || null;
    }
    return isPartenaire ? (voletsPartenaire[0] || null) : voletClient;
  }, [activeTab, voletClient, voletsPartenaire, isPartenaire]);

  useEffect(() => {
    if (!isEntreprise) return;
    api.get('/workflow-modeles').then((res) => setWorkflowModels((res.data || []).filter((m) => !m.archive))).catch(() => setWorkflowModels([]));
  }, [isEntreprise]);

  const refreshWorkflowProject = async () => {
    await fetchProjectDetails();
  };

  const applyWorkflowModel = async () => {
    if (!activeVolet || !workflowModelId) return;
    const hasCurrent = Boolean(activeVolet.workflowActif) || (activeVolet.etapes || []).length > 0;
    const confirmed = hasCurrent ? window.confirm('Le workflow actuel sera remplacé et conservé dans l’historique de ce volet. Continuer ?') : false;
    if (hasCurrent && !confirmed) return;
    setWorkflowBusy(true);
    try {
      await api.post(`/workflow-modeles/${workflowModelId}/apply`, { voletId: activeVolet.id, confirmReplacement: confirmed });
      await refreshWorkflowProject();
    } catch (err) { alert(err.response?.data?.message || err.response?.data?.error || 'Impossible d’appliquer ce modèle.'); }
    finally { setWorkflowBusy(false); }
  };

  const handleWorkflowModelCreated = async (model) => {
    setWorkflowModels((models) => [...models.filter((item) => String(item.id) !== String(model.id)), model]);
    if (workflowCreateTarget === 'partnerChange') {
      setPartnerChangeWorkflowModelId(String(model.id));
      return;
    }
    if (!activeVolet) return;
    setWorkflowModelId(String(model.id));
    const hasCurrent = Boolean(activeVolet.workflowActif) || (activeVolet.etapes || []).length > 0;
    const confirmReplacement = hasCurrent && window.confirm('Le workflow actuel sera conservé dans l’historique. Appliquer le nouveau workflow ?');
    if (hasCurrent && !confirmReplacement) return;
    setWorkflowBusy(true);
    try {
      await api.post(`/workflow-modeles/${model.id}/apply`, { voletId: activeVolet.id, confirmReplacement });
      await refreshWorkflowProject();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Workflow créé, mais impossible de l’appliquer au volet.');
    } finally { setWorkflowBusy(false); }
  };

  const closeWorkflow = async () => {
    if (!activeVolet || !window.confirm('Clôturer ce workflow ? Il restera consultable dans l’historique du volet.')) return;
    try {
      await api.post(`/workflow-modeles/volets/${activeVolet.id}/close`);
      await refreshWorkflowProject();
    } catch (err) { alert(err.response?.data?.message || err.response?.data?.error || 'Impossible de clôturer le workflow.'); }
  };


  const handleOpenDecision = (step, action) => {
    setSelectedStepForDecision(step);
    setDecisionAction(action);
    setDecisionComment('');
    setTargetStepIdForRenvoi('');
    setIsDecisionModalOpen(true);
  };

  const handleSubmitDecision = async () => {
    if (!selectedStepForDecision) return;
    if ((decisionAction === 'ROUVRIR' || decisionAction === 'REFUSER' || decisionAction === 'DEMANDER_MODIFICATION') && !decisionComment.trim()) {
      alert('Un motif est obligatoire pour cette action.');
      return;
    }
    if (decisionAction === 'RENVOYER') {
      if (!targetStepIdForRenvoi) {
        alert('Veuillez sélectionner l’étape précédente cible.');
        return;
      }
      if (!decisionComment.trim()) {
        alert('Un motif de renvoi est obligatoire.');
        return;
      }
    }
    try {
      setIsSubmittingDecision(true);
      await api.patch(`/projects/steps/${selectedStepForDecision.id}/decision`, {
        action: decisionAction,
        commentaire: decisionComment.trim(),
        cibleStepId: targetStepIdForRenvoi ? Number(targetStepIdForRenvoi) : null
      });
      setIsDecisionModalOpen(false);
      setSelectedStepForDecision(null);
      await fetchProjectDetails();
    } catch (err) {
      console.error('Erreur action sujet:', err);
      alert(err.response?.data?.error || 'Erreur lors de l’action sur l’étape.');
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  const runWorkflowAction = async (step, action, commentaire = '') => {
    try {
      await api.patch(`/projects/steps/${step.id}/decision`, { action, commentaire });
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || 'Impossible de mettre à jour cette étape.');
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
      const payload = {
        nom: newSujetNom.trim(), description: newSujetDescription.trim(), roleAutorise: newSujetRole,
        ordre: Number(newSujetOrder) || selectedSujet?.ordre || voletSteps.length + 1,
        actionsPossibles: selectedSujet?.actionsPossibles || 'APPROUVER,REJETER,DEMANDER_MODIFICATION,ROUVRIR'
      };
      const created = editingWorkflowStepId
        ? await api.put(`/workflow-modeles/volets/${activeVolet.id}/steps/${editingWorkflowStepId}`, payload)
        : await api.post(`/projects/${project.id}/volets/${activeVolet.id}/sujets`, payload);
      setIsSujetModalOpen(false);
      setNewSujetNom('');
      setNewSujetDescription('');
      setEditingWorkflowStepId(null);
      setSelectedSujetId(created.data?.id || null);
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de créer l’étape.');
    } finally {
      setIsSubmittingSujet(false);
    }
  };

  const editWorkflowStep = (step) => {
    setEditingWorkflowStepId(step.id);
    setNewSujetNom(step.nom || '');
    setNewSujetDescription(step.description || '');
    setNewSujetRole(step.roleAutorise || 'ENTREPRISE');
    setNewSujetOrder(String(step.ordre || 1));
    setIsSujetModalOpen(true);
  };

  const deleteWorkflowStep = async (step) => {
    if (!activeVolet || !window.confirm(`Supprimer l’étape « ${step.nom} » ?`)) return;
    try {
      await api.delete(`/workflow-modeles/volets/${activeVolet.id}/steps/${step.id}`);
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Impossible de supprimer cette étape.');
    }
  };

  const handleProjectStatusChange = async (statut) => {
    if (statut === 'ARCHIVE' && !isProjectFrozen) {
      if (window.confirm("Pour archiver et clôturer ce projet, vous devez valider l'ensemble des livrables et la checklist de fin de mission.\n\nSouhaitez-vous vous rendre sur l'onglet « Livrables et clôture » ?")) {
        setActiveTab('lifecycle');
      }
      return;
    }
    try {
      setIsUpdatingProjectStatus(true);
      const res = await api.patch(`/projects/${project.id}/status`, { statut });
      setProject(res.data);
      if (onProjectUpdated) onProjectUpdated(res.data);
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || 'Impossible de changer le statut du projet.');
    } finally {
      setIsUpdatingProjectStatus(false);
    }
  };


  const voletSteps = activeVolet?.etapes || [];
  const workflowIsActive = Boolean(activeVolet?.workflowActif) || (!Object.prototype.hasOwnProperty.call(activeVolet || {}, 'workflowActif') && voletSteps.length > 0);
  const totalSteps = voletSteps.length;
  const approvedSujets = voletSteps.filter((s) => ['VALIDEE', 'APPROUVE'].includes((s.statut || '').toUpperCase())).length;
  const waitingSujets = voletSteps.filter((s) => (s.statut || '').toUpperCase() === 'EN_ATTENTE_VALIDATION').length;
  const selectedSujet = voletSteps.find((s) => s.id === selectedSujetId) || voletSteps[0] || null;
  const selectedFil = selectedSujet?.evenements || [];
  const selectedStatut = (selectedSujet?.statut || '').toUpperCase();
  const selectedIsApproved = selectedStatut === 'VALIDEE' || selectedStatut === 'APPROUVE';
  const selectedIsRefused = selectedStatut === 'REFUSEE' || selectedStatut === 'REFUSE';
  const selectedIsClosed = selectedIsApproved || selectedIsRefused;
  const projectStatut = (project?.statut || '').toUpperCase();
  const isProjectFrozen = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(projectStatut);
  const isProjectPaused = projectStatut === 'EN_PAUSE';
  const isProjectLocked = isProjectFrozen || isProjectPaused;

  // Documents rattachés à ce volet / cette étape
  const documentsForCurrentStep = useMemo(() => {
    return documents.filter((d) => {
      if (selectedSujet && d.sujetId && String(d.sujetId) === String(selectedSujet.id)) return true;
      if (activeVolet && d.voletId && String(d.voletId) === String(activeVolet.id)) return true;
      return false;
    });
  }, [documents, selectedSujet, activeVolet]);

  // Étapes précédentes pour le renvoi
  const previousStepsForRenvoi = useMemo(() => {
    if (!selectedSujet) return [];
    return voletSteps.filter((s) => (s.ordre || 0) < (selectedSujet.ordre || 0));
  }, [voletSteps, selectedSujet]);

  const voletProgress = totalSteps > 0
    ? Math.round((approvedSujets / totalSteps) * 100)
    : 0;

  const isSelectedDouble = useMemo(() => {
    if (!selectedSujet) return false;
    const r = (selectedSujet.roleAutorise || '').toUpperCase();
    const v = (selectedSujet.validateur || '').toUpperCase();
    return r.includes('DOUBLE') || v.includes('DOUBLE');
  }, [selectedSujet]);

  const canUserValidateSelectedStep = useMemo(() => {
    if (!selectedSujet || selectedIsClosed || isProjectLocked) return false;
    const selectedStepStatus = (selectedSujet.statut || '').toUpperCase();
    if (!['EN_COURS', 'EN_ATTENTE_VALIDATION'].includes(selectedStepStatus)) return false;
    if (!isEntreprise && selectedStepStatus !== 'EN_ATTENTE_VALIDATION') return false;
    const r = (selectedSujet.roleAutorise || '').toUpperCase();
    const v = (selectedSujet.validateur || '').toUpperCase();
    const actions = getAllowedWorkflowActions(selectedSujet);
    if (!actions.has('APPROUVER') && !actions.has('REJETER') && !actions.has('DEMANDER_MODIFICATION')) return false;
    const isDouble = r.includes('DOUBLE') || v.includes('DOUBLE');

    if (isDouble) {
      if (isEntreprise) return !Boolean(selectedSujet.valideParEntreprise);
      if (isClient && activeVolet?.type === 'CLIENT') return !Boolean(selectedSujet.valideParTiers);
      if (isPartenaire && activeVolet?.type === 'PARTENAIRE') return !Boolean(selectedSujet.valideParTiers);
      return false;
    }

    if (isEntreprise) return r.includes('ENTREPRISE') || (!r.includes('CLIENT') && !r.includes('PARTENAIRE'));
    if (isClient && activeVolet?.type === 'CLIENT') {
      return r.includes('CLIENT') || v.includes('CLIENT');
    }
    if (isPartenaire && activeVolet?.type === 'PARTENAIRE') {
      return r.includes('PARTENAIRE') || v.includes('PARTENAIRE');
    }
    return false;
  }, [selectedSujet, selectedIsClosed, isProjectLocked, isEntreprise, isClient, isPartenaire, activeVolet]);

  const selectedAllowedActions = getAllowedWorkflowActions(selectedSujet);
  const validationRecipient = (selectedSujet?.roleAutorise || '').toUpperCase().includes('PARTENAIRE')
    || activeVolet?.type === 'PARTENAIRE'
    ? 'partenaire'
    : 'client';

  useEffect(() => {
    if (!isAdminUser || !project?.id) return;
    let active = true;
    setAssignmentOptionsError('');
    Promise.all([
      api.get('/projects/managers', { params: { projectId: project.id, includeInactive: true } }),
      api.get('/partners', { params: { assignable: true } })
    ]).then(([managerResponse, partnerResponse]) => {
      if (!active) return;
      setAvailableManagers(Array.isArray(managerResponse.data) ? managerResponse.data : []);
      setAvailablePartners(Array.isArray(partnerResponse.data) ? partnerResponse.data : []);
    }).catch(() => {
      if (!active) return;
      setAvailableManagers([]);
      setAvailablePartners([]);
      setAssignmentOptionsError('Impossible de charger les managers et partenaires. Vérifiez votre connexion puis réessayez.');
    });
    return () => { active = false; };
  }, [isAdminUser, project?.id]);

  useEffect(() => {
    setAssignmentManagerIds([...new Set([...(project?.managerIds || []), ...(project?.managerId ? [project.managerId] : [])].map(Number))]);
    setAssignmentPartnerIds((project?.volets || []).filter((v) => v.type === 'PARTENAIRE' && v.statut === 'ACTIF').map((v) => Number(v.partenaireId)));
  }, [project?.id, project?.managerIds, project?.managerId, project?.volets]);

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
  const managerNames = getUniqueManagerNames(project);
  const managerName = managerNames.join(', ') || 'Aucun manager assigné';
  const uniqueAvailableManagers = [...new Map(availableManagers.map((manager) => [String(manager.id), manager])).values()];
  const associatedPartnerIds = new Set((project?.volets || []).filter((v) => v.type === 'PARTENAIRE').map((v) => Number(v.partenaireId)));
  const availableChangePartners = availablePartners.filter((p) => p.actif === true && !associatedPartnerIds.has(Number(p.id)));
  const alreadyAssociatedPartnerNames = availablePartners.filter((p) => p.actif === true && associatedPartnerIds.has(Number(p.id))).map((p) => p.raisonSociale || `${p.prenom} ${p.nom}`);
  const inactivePartnerNames = availablePartners.filter((p) => p.actif !== true).map((p) => p.raisonSociale || `${p.prenom} ${p.nom}`);
  const projectStarted = (project?.statut || '').toUpperCase() !== 'PLANIFIE';

  const saveAssignments = async () => {
    setIsUpdatingAssignments(true);
    setAssignmentMessage('');
    setAssignmentMessageType('success');
    try {
      const res = await api.put(`/projects/${project.id}/assignments`, {
        managerIds: [...new Set(assignmentManagerIds)],
        partnerIds: [...new Set(assignmentPartnerIds)]
      });
      setProject(res.data);
      onProjectUpdated?.(res.data);
      if (activeTab.startsWith('volet-partenaire')) {
        const selectedId = activeTab.startsWith('volet-partenaire-')
          ? Number(activeTab.replace('volet-partenaire-', ''))
          : null;
        const activePartnerVolets = (res.data.volets || []).filter((volet) =>
          volet.type === 'PARTENAIRE' && (volet.statut || '').toUpperCase() === 'ACTIF'
        );
        const selectedStillActive = selectedId
          ? activePartnerVolets.some((volet) => Number(volet.id) === selectedId)
          : activePartnerVolets.length > 0;
        if (!selectedStillActive) setActiveTab('overview');
      }
      setAssignmentMessage('Les affectations ont été mises à jour.');
    } catch (err) {
      setAssignmentMessageType('error');
      setAssignmentMessage(err.response?.data?.error || 'Impossible de mettre à jour les affectations. Vérifiez les choix puis réessayez.');
    } finally {
      setIsUpdatingAssignments(false);
    }
  };

  return (
    <div className={`prj-detail-page${embeddedInShell ? ' prj-detail-embedded' : ''}`}>
      {/* ── Breadcrumb ──────────────────────────────────────────── */}
      {!embeddedInShell && <div className="prj-detail-breadcrumb">
        <button type="button" className="prj-detail-back-btn" onClick={onBack}>
          Entreprise
        </button>
        <span className="crumb-sep">›</span>
        <span className="crumb-current">Détail du projet</span>
      </div>}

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
                  {isProjectFrozen && <option value="ARCHIVE">Archivé</option>}
                </select>
              )}
            </div>
            <h1 className="prj-detail-title">{project.nom}</h1>
            <p className="prj-detail-subtitle">{isPartenaire ? `Piloté par ${managerName}` : `${clientName} · Piloté par ${managerName}`}</p>
          </div>
        </div>
      </div>

      {/* ── Status Alert Banner (Archived / Paused) ── */}
      {isProjectFrozen && (
        <div className="prj-status-alert-banner prj-status-alert-banner--archive">
          <div className="prj-status-alert-icon">
            <Icon name="archive" size={22} />
          </div>
          <div className="prj-status-alert-text">
            <strong>Projet Archivé & Clôturé</strong>
            <p>Ce dossier est conservé en lecture seule pour consultation et audit historique. Les étapes, tâches et réunions ne sont plus modifiables.</p>
          </div>
          {isEntreprise && (
            <button
              type="button"
              className="prj-status-alert-action-btn"
              disabled={isUpdatingProjectStatus}
              onClick={() => handleProjectStatusChange('ACTIF')}
            >
              <Icon name="refresh" size={14} />
              <span>Réactiver le projet</span>
            </button>
          )}
        </div>
      )}

      {isProjectPaused && (
        <div className="prj-status-alert-banner prj-status-alert-banner--pause">
          <div className="prj-status-alert-icon">
            <Icon name="clock" size={22} />
          </div>
          <div className="prj-status-alert-text">
            <strong>Projet en Pause</strong>
            <p>Les validations d'étapes et ajouts de tâches sont temporairement suspendus. Les échanges par message restent actifs.</p>
          </div>
          {isEntreprise && (
            <button
              type="button"
              className="prj-status-alert-action-btn"
              disabled={isUpdatingProjectStatus}
              onClick={() => handleProjectStatusChange('ACTIF')}
            >
              <Icon name="check" size={14} />
              <span>Reprendre le projet</span>
            </button>
          )}
        </div>
      )}

      {isAdminUser && <details className="prj-assignment-editor">
        <summary>Gérer les managers et partenaires</summary>
        <div className="prj-assignment-editor-grid">
          {assignmentOptionsError && <p className="prj-assignment-error" role="alert">{assignmentOptionsError}</p>}
          <section>
            <h3>Managers assignés</h3>
            {uniqueAvailableManagers.map((manager) => <label key={manager.id}>
              <input className="prj-assignment-checkbox" type="checkbox" disabled={!manager.actif && !assignmentManagerIds.includes(Number(manager.id))} checked={assignmentManagerIds.includes(Number(manager.id))}
                onChange={(e) => setAssignmentManagerIds((ids) => e.target.checked ? [...ids, Number(manager.id)] : ids.filter((id) => id !== Number(manager.id)))} />
              {manager.nom}
            </label>)}
            {!assignmentOptionsError && !availableManagers.length && <small>Aucun manager actif disponible.</small>}
          </section>
          <section>
            <h3>Partenaires du projet</h3>
            {availablePartners.map((partner) => {
              const partnerVolet = (project?.volets || []).find((v) => v.type === 'PARTENAIRE' && Number(v.partenaireId) === Number(partner.id) && v.statut === 'ACTIF');
              const cannotRemove = Boolean(partnerVolet) && (projectStarted || (partnerVolet.etapes || []).some((e) => ['VALIDEE', 'APPROUVEE'].includes((e.statut || '').toUpperCase())) || (partnerVolet.taches || []).some((t) => (t.statut || '').toUpperCase() === 'TERMINEE'));
              const checked = assignmentPartnerIds.includes(Number(partner.id));
              return <label key={partner.id} title={cannotRemove ? 'Utilisez Changer de partenaire' : undefined}>
              <input className="prj-assignment-checkbox" type="checkbox" checked={checked} disabled={partner.actif !== true || (checked && cannotRemove)} title={partner.actif !== true ? 'Partenaire inactif : activez-le avant de l’affecter' : checked && cannotRemove ? 'Utilisez Changer de partenaire' : undefined}
                onChange={(e) => setAssignmentPartnerIds((ids) => e.target.checked ? [...ids, Number(partner.id)] : ids.filter((id) => id !== Number(partner.id)))} />
              {partner.raisonSociale || `${partner.prenom} ${partner.nom}`}{partner.actif !== true && <small className="prj-partner-inactive-label"> · Inactif</small>}
            </label>;})}
            {!assignmentOptionsError && !availablePartners.length && <small>Aucun partenaire disponible.</small>}
          </section>
        </div>
        <section className="prj-partner-change-list">
          <h3>Changer de partenaire</h3>
          {availableChangePartners.length === 0 && <p>Aucun partenaire de remplacement admissible.{alreadyAssociatedPartnerNames.length > 0 ? ` Partenaire(s) déjà associé(s) à ce projet : ${alreadyAssociatedPartnerNames.join(', ')}.` : ''}{inactivePartnerNames.length > 0 ? ` Partenaire(s) inactif(s) à activer : ${inactivePartnerNames.join(', ')}.` : ''}</p>}
          {(project?.volets || []).filter((v) => v.type === 'PARTENAIRE' && v.statut === 'ACTIF').map((volet) => <div className="prj-partner-change-row" key={volet.id}>
            <span>{volet.partenaireNom || 'Partenaire'}</span>
            <Button type="button" variant="secondary" size="sm" disabled={availableChangePartners.length === 0} title={availableChangePartners.length === 0 ? 'Aucun partenaire de remplacement admissible' : undefined} onClick={() => { setPartnerChangeVolet(volet); setPartnerChangeId(''); setPartnerChangeReason(''); setPartnerChangeWorkflowModelId(workflowModels[0]?.id ? String(workflowModels[0].id) : ''); setPartnerChangeStep(1); setPartnerChangeConfirmed(false); setPartnerChangeError(''); }}>Changer de partenaire</Button>
          </div>)}
        </section>
        {partnerChangeVolet && <div className="prj-partner-change-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setPartnerChangeVolet(null); }}><div className="prj-partner-change-panel" ref={partnerChangeDialogRef} role="dialog" aria-modal="true" aria-label="Changer de partenaire" tabIndex={-1}>
          <h3>Changer le partenaire · {partnerChangeVolet.partenaireNom || 'Volet partenaire'}</h3>
          {(() => { const started = (project?.statut || '').toUpperCase() !== 'PLANIFIE' || (partnerChangeVolet.etapes || []).some((e) => ['VALIDEE', 'APPROUVEE'].includes((e.statut || '').toUpperCase())) || (partnerChangeVolet.taches || []).some((t) => (t.statut || '').toUpperCase() === 'TERMINEE'); return <>
            <p className="prj-partner-change-notice"><Icon name="alertCircle" size={18} />{started ? 'Le projet a démarré. Un nouveau workflow et une décision de reprise sont nécessaires.' : 'Le projet n’a pas démarré. Le volet actuel sera conservé dans l’historique.'}</p>
            <label>Nouveau partenaire<select value={partnerChangeId} onChange={(e) => setPartnerChangeId(e.target.value)}><option value="">Sélectionner</option>{availableChangePartners.map((p) => <option key={p.id} value={p.id}>{p.raisonSociale || `${p.prenom} ${p.nom}`}</option>)}</select>{availableChangePartners.length === 0 && <small>Aucun partenaire disponible.</small>}</label>
            <label>Motif<textarea minLength={20} maxLength={2000} value={partnerChangeReason} onChange={(e) => setPartnerChangeReason(e.target.value)} placeholder="Expliquez le changement" aria-describedby="partner-change-reason-help partner-change-reason-error" aria-invalid={partnerChangeReason.trim().length < 20} /><small id="partner-change-reason-help">{partnerChangeReason.trim().length}/20 caractères minimum</small>{partnerChangeReason.trim().length < 20 && <small id="partner-change-reason-error" className="prj-partner-change-error">Le motif doit contenir au moins 20 caractères.</small>}</label>
            {(!started || partnerChangeStep === 2) && <section className="prj-partner-workflow-picker">
              <label htmlFor="partner-change-workflow-model">Workflow du nouveau volet</label>
              <select id="partner-change-workflow-model" value={partnerChangeWorkflowModelId} onChange={(e) => setPartnerChangeWorkflowModelId(e.target.value)}><option value="">Choisir un workflow existant</option>{workflowModels.map((model) => <option key={model.id} value={model.id}>{model.nom}</option>)}</select>
              <Button type="button" variant="secondary" size="sm" onClick={() => { setWorkflowCreateTarget('partnerChange'); setIsWorkflowCreateModalOpen(true); }}>Créer un workflow</Button>
            </section>}
            {started && <>
              <ol className="prj-partner-change-steps" aria-label="Étapes du changement">{['Partenaire et motif', 'Workflow', 'Reprise'].map((label, index) => <li key={label} className={partnerChangeStep >= index + 1 ? 'is-current' : ''} aria-current={partnerChangeStep === index + 1 ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
              {partnerChangeStep === 3 && <><label>Reprise des tâches ouvertes<select value={partnerChangeTasks} onChange={(e) => setPartnerChangeTasks(e.target.value)}><option value="REAFFECTER">Réaffecter au nouveau partenaire</option><option value="ANNULER">Annuler</option></select></label><p>Les étapes validées restent dans l’ancien volet et les documents sont conservés.</p><label className="prj-partner-change-check"><input className="prj-assignment-checkbox" type="checkbox" checked={partnerChangeConfirmed} onChange={(e) => setPartnerChangeConfirmed(e.target.checked)} /> Je confirme le changement et ses conséquences.</label></>}
            </>}
            {partnerChangeError && <p role="alert" className="prj-assignment-error">{partnerChangeError}</p>}
            <div className="prj-partner-change-actions"><Button type="button" variant="secondary" size="sm" onClick={() => setPartnerChangeVolet(null)}>Annuler</Button>{started && partnerChangeStep < 3 && <Button type="button" variant="primary" size="sm" disabled={!partnerChangeId || availableChangePartners.length === 0 || partnerChangeReason.trim().length < 20 || (partnerChangeStep === 2 && !partnerChangeWorkflowModelId)} onClick={() => setPartnerChangeStep((s) => s + 1)}>Continuer</Button>}{started && partnerChangeStep === 3 && <Button type="button" variant="secondary" size="sm" onClick={() => setPartnerChangeStep(2)}>Retour</Button>}{(!started || (partnerChangeStep === 3 && partnerChangeConfirmed)) && <Button type="button" variant="primary" size="sm" disabled={partnerChangeBusy || !partnerChangeId || availableChangePartners.length === 0 || partnerChangeReason.trim().length < 20 || !partnerChangeWorkflowModelId} onClick={async () => { setPartnerChangeBusy(true); setPartnerChangeError(''); try { await api.post(`/projects/${project.id}/volets/${partnerChangeVolet.id}/${started ? 'changement-partenaire' : 'remplacer-partenaire'}`, { nouveauPartenaireId: Number(partnerChangeId), motif: partnerChangeReason.trim(), workflowModeleId: Number(partnerChangeWorkflowModelId), ...(started ? { repriseTaches: partnerChangeTasks } : {}) }); const refreshed = await api.get(`/projects/${project.id}`); setProject(refreshed.data); setAssignmentPartnerIds((refreshed.data.volets || []).filter((v) => v.type === 'PARTENAIRE' && v.statut === 'ACTIF').map((v) => Number(v.partenaireId))); setPartnerChangeVolet(null); } catch (e) { setPartnerChangeError(e.response?.data?.error || 'Impossible de changer le partenaire.'); } finally { setPartnerChangeBusy(false); } }}>{partnerChangeBusy ? 'Enregistrement…' : 'Confirmer le changement'}</Button>}</div>
          </>; })()}
        </div></div>}
        <p>Le client reste inchangé. Retirer un partenaire ferme son volet et conserve son historique ; le réassocier rouvre ce volet.</p>
        <button type="button" onClick={saveAssignments} disabled={isUpdatingAssignments || Boolean(assignmentOptionsError)}>
          {isUpdatingAssignments ? 'Enregistrement…' : 'Enregistrer les affectations'}
        </button>
        {assignmentMessage && <span role={assignmentMessageType === 'error' ? 'alert' : 'status'} className={assignmentMessageType === 'error' ? 'prj-assignment-error' : 'prj-assignment-success'}>{assignmentMessage}</span>}
      </details>}

      {/* ── Navigation Tabs ────────────────────────────────────── */}
      {isPartenaire ? <Tabs
        className="partner-detail-tabs"
        label="Onglets du projet partenaire"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { value: 'overview', label: 'Avancement' },
          ...voletsPartenaire.map((volet) => ({
            value: `volet-partenaire-${volet.id}`,
            label: voletsPartenaire.length === 1 ? 'Workflow' : (volet.partenaireNom || 'Workflow'),
          })),
          { value: 'taches', label: 'Tâches' },
          { value: 'meetings', label: 'Réunions' },
          { value: 'messages', label: 'Messages' },
          { value: 'documents', label: 'Documents' },
          { value: 'lifecycle', label: 'Livrables et clôture' },
        ]}
      /> : <nav className="prj-detail-nav-tabs">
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
            {isClient ? 'Mon Volet' : 'Volet client'} {activeTab === 'volet-client' && '(actif)'}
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
              {vp.partenaireNom ? `Volet — ${vp.partenaireNom}` : 'Volet partenaire'}
            </button>
          ))
        ) : null}

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'meetings' ? 'active' : ''}`}
          onClick={() => setActiveTab('meetings')}
        >
          Réunions
        </button>

        {!isClient && (
          <button
            type="button"
            className={`prj-detail-tab-btn ${activeTab === 'taches' ? 'active' : ''}`}
            onClick={() => setActiveTab('taches')}
          >
            Tâches
          </button>
        )}

        {!isClient && (
          <button
            type="button"
            className={`prj-detail-tab-btn ${activeTab === 'messages' ? 'active' : ''}`}
            onClick={() => setActiveTab('messages')}
          >
            Messages
          </button>
        )}

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
          onClick={() => setActiveTab('documents')}
        >
          Documents
        </button>

        <button
          type="button"
          className={`prj-detail-tab-btn ${activeTab === 'lifecycle' ? 'active' : ''}`}
          onClick={() => setActiveTab('lifecycle')}
        >
          Livrables et clôture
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
      </nav>}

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
                    ? (isClient ? 'MON VOLET' : 'VOLET CLIENT')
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
                <div className="prj-volet-progression-label">Étapes validées</div>
                <div style={{ fontSize: '13px', color: '#94a3b8', marginTop: '2px' }}>
                  {approvedSujets}/{totalSteps} étapes validées
                </div>
              </div>


            </div>
          </div>

          {/* 3 KPI Cards */}
          <div className="prj-volet-stats-grid">
            <div className="prj-volet-kpi-card">
              <div className="prj-volet-kpi-icon">
                <Icon name="checkCircle" size={18} />
              </div>
              <div>
                <div className="prj-volet-kpi-value">
                  {approvedSujets} / {totalSteps || 0}
                </div>
                <div className="prj-volet-kpi-label">Étapes validées</div>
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
                <div className="prj-volet-kpi-label">Étapes à valider</div>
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
            {/* 1. Frise chronologique (Timeline professionnelle immuable) */}
            <div className="prj-detail-box prj-timeline-column">
              <div className="prj-detail-box-header">
                <div>
                  <h3 className="prj-detail-box-title">{isClient ? "Aides & étapes de Mon Volet" : "Chronologie des étapes"}</h3>
                  <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
                    Traçabilité séquentielle et journal d'audit immuable
                  </div>
                </div>
                {isEntreprise && !isProjectLocked && (
                  <button
                    type="button"
                    className="prj-btn-text-action"
                    onClick={() => {
                      setEditingWorkflowStepId(null);
                      setNewSujetOrder(String(voletSteps.length + 1));
                      setNewSujetDescription('');
                      setNewSujetRole(activeVolet.type === 'PARTENAIRE' ? 'PARTENAIRE' : 'CLIENT');
                      setIsSujetModalOpen(true);
                    }}
                  >
                    <Icon name="plus" size={13} />
                    <span>Nouvelle étape</span>
                  </button>
                )}
              </div>

              {isEntreprise && !isProjectLocked && activeVolet?.statut === 'ACTIF' && (
                <div className="prj-workflow-toolbar" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '0 0 14px' }}>
                  <select aria-label="Modèle de workflow" value={workflowModelId} onChange={(e) => setWorkflowModelId(e.target.value)}>
                    <option value="">Choisir un modèle actif</option>
                    {workflowModels.map((model) => <option key={model.id} value={model.id}>{model.nom}</option>)}
                  </select>
                  <button type="button" className="prj-btn-outline" disabled={!workflowModelId || workflowBusy} onClick={applyWorkflowModel}>
                    {workflowBusy ? 'Application…' : (workflowIsActive ? 'Changer de workflow' : 'Appliquer un modèle')}
                  </button>
                  {!workflowIsActive && <button type="button" className="prj-btn-outline" disabled={workflowBusy} onClick={() => { setWorkflowCreateTarget('activeVolet'); setIsWorkflowCreateModalOpen(true); }}>Créer un workflow</button>}
                  {workflowIsActive && <button type="button" className="prj-btn-outline" onClick={closeWorkflow}>Clôturer le workflow</button>}
                  {workflowIsActive && <span className="text-muted">{activeVolet.workflowNom || 'Workflow actif'}</span>}
                </div>
              )}

              <div className="prj-timeline-list">
                {voletSteps.length > 0 ? (
                  voletSteps.map((step, idx) => {
                    const meta = sujetStatusMeta(step.statut);
                    const isActive = (selectedSujet?.id || selectedSujetId) === step.id;
                    const dateDecision = step.decisionAt ? formatFilDate(step.decisionAt) : null;
                    const decisionAuteur = step.decisionParNom || '';
                    const isReopened = (step.nom || '').includes('[Réouverture');

                    return (
                      <button
                        type="button"
                        key={step.id}
                        className={`prj-timeline-item ${isActive ? 'active' : ''} ${meta.cls}`}
                        onClick={() => setSelectedSujetId(step.id)}
                      >
                        <div className="prj-timeline-axis">
                          <div className={`prj-timeline-node-circle ${meta.cls}`}>
                            <Icon name={meta.iconName} size={14} />
                          </div>
                          {idx < voletSteps.length - 1 && <div className="prj-timeline-line" />}
                        </div>
                        <div className="prj-timeline-content">
                          <div className="prj-timeline-header-row">
                            <span className="prj-timeline-step-ordinal">
                              Étape {step.ordre || idx + 1}
                            </span>
                            <span className={`prj-sujet-status ${meta.cls}`}>
                              <Icon name={meta.iconName} size={11} />
                              <span>{meta.label}</span>
                            </span>
                          </div>
                          <div className="prj-timeline-step-name">
                            {step.nom}
                          </div>
                          {step.description && <div className="prj-timeline-step-meta">{step.description}</div>}
                          <div className="prj-timeline-step-meta">
                            {step.statut === 'VALIDEE' && dateDecision && (
                              <span>Validé le {dateDecision} {decisionAuteur && `· ${decisionAuteur}`}</span>
                            )}
                            {step.statut === 'REFUSEE' && (
                              <span className="text-danger">
                                Refusé {dateDecision ? `le ${dateDecision}` : ''} {decisionAuteur && `· ${decisionAuteur}`}
                              </span>
                            )}
                            {(step.statut === 'EN_COURS' || step.statut === 'EN_REVISION') && (
                              <span className="text-warning">
                                {isReopened ? 'Occurrence active suite au renvoi' : 'En cours d’évaluation'}
                              </span>
                            )}
                            {step.statut === 'EN_ATTENTE_VALIDATION' && (
                              <span>En attente de validation ({step.validateur || step.roleAutorise})</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="prj-empty-list">Aucune étape définie sur ce volet.</div>
                )}
              </div>
              {(activeVolet.workflowHistorique || []).length > 0 && (
                <details className="prj-workflow-history" style={{ marginTop: 16 }}>
                  <summary>Historique des workflows ({activeVolet.workflowHistorique.length})</summary>
                  {activeVolet.workflowHistorique.map((workflow) => (
                    <div key={workflow.id} style={{ padding: '10px 4px', borderBottom: '1px solid #e2e8f0' }}>
                      <strong>{workflow.nom}</strong> <span className="text-muted">· Clôturé</span>
                      {(workflow.etapes || []).map((step) => <div key={step.id} style={{ fontSize: 13, padding: '3px 10px' }}>{step.ordre}. {step.nom} — {sujetStatusMeta(step.statut).label}</div>)}
                    </div>
                  ))}
                </details>
              )}
            </div>

            {/* 2. Composant de "Formulaire d'État" automatisé */}
            <div className="prj-detail-box prj-state-form-box">
              <div className="prj-detail-box-header">
                <div>
                  <h3 className="prj-detail-box-title">
                    {selectedSujet ? selectedSujet.nom : 'Formulaire d’état'}
                  </h3>
                  {selectedSujet && (
                    <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
                      Validateur habilité : <strong>{selectedSujet.validateur || selectedSujet.roleAutorise || 'Entreprise'}</strong>
                    </div>
                  )}
                </div>
                {selectedSujet && (
                  <span className={`prj-sujet-status ${sujetStatusMeta(selectedSujet.statut).cls}`}>
                    <Icon name={sujetStatusMeta(selectedSujet.statut).iconName} size={12} />
                    <span>{sujetStatusMeta(selectedSujet.statut).label}</span>
                  </span>
                )}
              </div>

              {selectedSujet ? (
                <div className="prj-state-form-content">
                  {isEntreprise && workflowIsActive && !isProjectLocked && !['VALIDEE', 'REFUSEE', 'EN_REVISION'].includes((selectedSujet.statut || '').toUpperCase()) && (
                    <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                      <button type="button" className="prj-btn-outline" onClick={() => editWorkflowStep(selectedSujet)}>Modifier l’étape</button>
                      <button type="button" className="prj-btn-outline" onClick={() => deleteWorkflowStep(selectedSujet)}>Supprimer l’étape</button>
                    </div>
                  )}
                  {/* CAS 1 : Étape VALIDÉE -> Récapitulatif figé en lecture seule */}
                  {selectedIsApproved && (
                    <div className="prj-state-card prj-state-approved">
                      <div className="prj-state-banner">
                        <div className="prj-state-icon-badge approved">
                          <Icon name="checkCircle" size={20} />
                        </div>
                        <div>
                          <h4 className="prj-state-card-title approved">Étape validée et scellée</h4>
                          <p className="prj-state-card-desc">
                            Cette étape a été formellement approuvée. Les accords et livrables sont verrouillés.
                          </p>
                        </div>
                      </div>

                      <div className="prj-readonly-details-grid">
                        <div className="prj-readonly-item">
                          <label>Signé / Validé par</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionParNom || 'Utilisateur CBE'}</div>
                        </div>
                        <div className="prj-readonly-item">
                          <label>Date de validation</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionAt ? formatFilDate(selectedSujet.decisionAt) : 'Non renseignée'}</div>
                        </div>
                        {selectedSujet.decisionCommentaire && (
                          <div className="prj-readonly-item" style={{ gridColumn: 'span 2' }}>
                            <label>Remarques de validation</label>
                            <div className="prj-readonly-val prj-quote-box">{selectedSujet.decisionCommentaire}</div>
                          </div>
                        )}
                      </div>

                      {/* Documents liés (RG-05) */}
                      <div className="prj-linked-documents-section">
                        <div className="prj-linked-docs-header">
                          <Icon name="file" size={14} />
                          <h5>Documents associés à l’étape</h5>
                        </div>
                        {documentsForCurrentStep.length > 0 ? (
                          <div className="prj-linked-docs-list">
                            {documentsForCurrentStep.map((doc) => (
                              <div key={doc.id} className="prj-linked-doc-item">
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                  <Icon name="file" size={14} />
                                  <strong>{doc.nom}</strong>
                                </span>
                                <button
                                  type="button"
                                  className="prj-btn-outline"
                                  style={{ padding: '4px 10px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                  onClick={() => handleDownloadDoc(doc)}
                                >
                                  <Icon name="download" size={12} />
                                  <span>Télécharger</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ fontSize: '13px', color: '#94a3b8', fontStyle: 'italic', padding: '6px 0' }}>
                            Aucun document rattaché spécifiquement à cette étape.
                          </div>
                        )}
                      </div>

                      {/* Option de réouverture exceptionnelle */}
                      {(isEntreprise || (isClient && (selectedSujet.roleAutorise || '').toUpperCase() === 'CLIENT')) && !isProjectLocked && (
                        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e2e8f0', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="prj-btn-outline"
                            style={{ fontSize: '13px', color: '#d97706', borderColor: '#fde68a', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                            onClick={() => handleOpenDecision(selectedSujet, 'ROUVRIR')}
                          >
                            <Icon name="refresh" size={13} />
                            <span>Demander une réouverture exceptionnelle</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* CAS 2 : Étape REFUSÉE -> Motif du refus et fige la ligne */}
                  {selectedIsRefused && (
                    <div className="prj-state-card prj-state-refused">
                      <div className="prj-state-banner">
                        <div className="prj-state-icon-badge refused">
                          <Icon name="xCircle" size={20} />
                        </div>
                        <div>
                          <h4 className="prj-state-card-title refused">Étape refusée / renvoyée</h4>
                          <p className="prj-state-card-desc">
                            Cette étape a été rejetée ou renvoyée à une phase antérieure. La décision est scellée dans l'audit.
                          </p>
                        </div>
                      </div>

                      <div className="prj-readonly-details-grid">
                        <div className="prj-readonly-item">
                          <label>Refusé par</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionParNom || 'Client'}</div>
                        </div>
                        <div className="prj-readonly-item">
                          <label>Date d’enregistrement</label>
                          <div className="prj-readonly-val">{selectedSujet.decisionAt ? formatFilDate(selectedSujet.decisionAt) : 'Non renseignée'}</div>
                        </div>
                        <div className="prj-readonly-item" style={{ gridColumn: 'span 2' }}>
                          <label>Motif formel du refus / renvoi</label>
                          <div className="prj-readonly-val prj-motif-box">
                            {selectedSujet.decisionCommentaire || 'Aucun motif renseigné.'}
                          </div>
                        </div>
                      </div>

                      <div className="prj-state-info-note">
                        <Icon name="clock" size={14} />
                        <span>Une nouvelle occurrence de travail a été générée dans la chronologie pour intégrer les corrections requises.</span>
                      </div>
                    </div>
                  )}

                  {/* CAS 3 : Étape EN COURS / EN RÉVISION -> Gros boutons professionnels */}
                  {!selectedIsClosed && (
                    <div className="prj-state-card prj-state-in-progress">
                      <div className="prj-state-banner">
                        <div className="prj-state-icon-badge in-progress">
                          <Icon name="alertCircle" size={20} />
                        </div>
                        <div>
                          <h4 className="prj-state-card-title in-progress">Étape en cours d’évaluation</h4>
                          <p className="prj-state-card-desc">
                            Veuillez statuer sur les livrables de cette étape pour valider le jalon ou renvoyer en révision.
                          </p>
                        </div>
                      </div>

                      {/* Contexte généré automatiquement lors d'une réouverture */}
                      {selectedSujet.conditionsPassage && (
                        <div className="prj-state-context-box">
                          <div className="prj-state-context-header">
                            <Icon name="file" size={13} />
                            <strong>Contexte enregistré (informatif)</strong>
                          </div>
                          <span>{selectedSujet.conditionsPassage}</span>
                        </div>
                      )}

                      {/* Encart Double Validation : État des 2 signatures */}
                      {isSelectedDouble && (
                        <div style={{
                          margin: '16px 0',
                          padding: '16px',
                          background: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px'
                        }}>
                          <div style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#1c2d42', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Icon name="checkCircle" size={16} />
                            <span>Double validation requise pour valider ce jalon</span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                            {/* Signature Entreprise */}
                            <div style={{
                              padding: '12px',
                              borderRadius: '6px',
                              background: selectedSujet.valideParEntreprise ? '#ebfbee' : '#fff8ea',
                              border: `1px solid ${selectedSujet.valideParEntreprise ? '#107e3e' : '#b25900'}`
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <span style={{ fontSize: '13px', fontWeight: 600, color: '#1c2d42' }}>Entreprise CBE</span>
                                <span style={{
                                  fontSize: '13px',
                                  fontWeight: 700,
                                  color: selectedSujet.valideParEntreprise ? '#107e3e' : '#b25900'
                                }}>
                                  {selectedSujet.valideParEntreprise ? 'Validé' : 'En attente'}
                                </span>
                              </div>
                              <div style={{ fontSize: '13px', color: '#64748b' }}>
                                {selectedSujet.valideParEntreprise
                                  ? `Signé par ${selectedSujet.entrepriseValidateurNom || 'Entreprise'}${selectedSujet.entrepriseValideAt ? ' le ' + formatFilDate(selectedSujet.entrepriseValideAt) : ''}`
                                  : 'En attente de la signature Entreprise'}
                              </div>
                            </div>

                            {/* Signature Tiers (Client ou Partenaire) */}
                            <div style={{
                              padding: '12px',
                              borderRadius: '6px',
                              background: selectedSujet.valideParTiers ? '#ebfbee' : '#fff8ea',
                              border: `1px solid ${selectedSujet.valideParTiers ? '#107e3e' : '#b25900'}`
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                <span style={{ fontSize: '13px', fontWeight: 600, color: '#1c2d42' }}>
                                  {activeVolet?.type === 'PARTENAIRE' ? 'Partenaire' : 'Client'}
                                </span>
                                <span style={{
                                  fontSize: '13px',
                                  fontWeight: 700,
                                  color: selectedSujet.valideParTiers ? '#107e3e' : '#b25900'
                                }}>
                                  {selectedSujet.valideParTiers ? 'Validé' : 'En attente'}
                                </span>
                              </div>
                              <div style={{ fontSize: '13px', color: '#64748b' }}>
                                {selectedSujet.valideParTiers
                                  ? `Signé par ${selectedSujet.tiersValidateurNom || (activeVolet?.type === 'PARTENAIRE' ? 'Partenaire' : 'Client')}${selectedSujet.tiersValideAt ? ' le ' + formatFilDate(selectedSujet.tiersValideAt) : ''}`
                                  : `En attente de la signature du ${activeVolet?.type === 'PARTENAIRE' ? 'Partenaire' : 'Client'}`}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Les boutons d'action professionnels ou message de statut */}
                      {isEntreprise && selectedStatut === 'EN_REVISION' && !isProjectLocked && (
                        <div style={{ marginTop: 16, padding: 14, borderRadius: 8, background: '#fff7ed', border: '1px solid #fed7aa' }}>
                          <strong>Étape rejetée : correction requise.</strong>
                          <p style={{ margin: '6px 0 10px' }}>Corrigez les éléments demandés, puis soumettez à nouveau l’étape pour validation.</p>
                          <button type="button" className="prj-btn-primary-action" onClick={() => runWorkflowAction(selectedSujet, 'MODIFIER', 'Correction démarrée par l’entreprise.')}>Commencer la correction</button>
                        </div>
                      )}
                      {isEntreprise && selectedStatut === 'EN_COURS' && !isProjectLocked
                        && ['CLIENT', 'PARTENAIRE'].some((role) => (selectedSujet.roleAutorise || '').toUpperCase().includes(role)) && (
                          <div style={{ marginTop: 16 }}>
                            <p style={{ margin: '0 0 8px', fontSize: 13, color: '#64748b' }}>
                              L’étape sera transmise au {validationRecipient}. Il pourra l’approuver ou demander une correction selon les décisions autorisées.
                            </p>
                            <button type="button" className="prj-btn-primary-action" onClick={() => runWorkflowAction(selectedSujet, 'SOUMETTRE_VALIDATION', `Étape envoyée au ${validationRecipient} pour validation.`)}>
                              Envoyer au {validationRecipient} pour validation
                            </button>
                          </div>
                        )}
                      {isProjectLocked ? (
                        <div style={{ marginTop: '16px', padding: '14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', textAlign: 'center', fontSize: '13px', color: '#64748b' }}>
                          Les validations et renvois d'étape sont verrouillés (projet {isProjectPaused ? 'en pause' : 'archivé'}).
                        </div>
                      ) : canUserValidateSelectedStep ? (
                        <div className="prj-dual-action-buttons-container">
                          {selectedAllowedActions.has('APPROUVER') && <button
                            type="button"
                            className="prj-big-btn-validate"
                            onClick={() => handleOpenDecision(selectedSujet, 'APPROUVER')}
                          >
                            <div className="prj-big-btn-icon-wrap validate">
                              <Icon name="checkCircle" size={20} />
                            </div>
                            <div className="prj-big-btn-text">
                              <strong>
                                {isSelectedDouble
                                  ? (isEntreprise ? 'Valider la composante Entreprise' : (isClient ? 'Valider en tant que Client' : 'Valider en tant que Partenaire'))
                                  : 'Valider et clore l’étape'}
                              </strong>
                              <span>
                                {isSelectedDouble
                                  ? 'Apposer votre signature requise pour ce jalon'
                                  : 'Approuver formellement et débloquer l’étape suivante'}
                              </span>
                            </div>
                          </button>}

                          {selectedAllowedActions.has('REJETER') && (
                            <button type="button" className="prj-big-btn-return" onClick={() => handleOpenDecision(selectedSujet, 'REFUSER')}>
                              <div className="prj-big-btn-icon-wrap return"><Icon name="xCircle" size={20} /></div>
                              <div className="prj-big-btn-text"><strong>Rejeter</strong><span>Un motif sera demandé et l’étape reviendra à l’entreprise.</span></div>
                            </button>
                          )}
                          {selectedAllowedActions.has('DEMANDER_MODIFICATION') && (
                            <button type="button" className="prj-big-btn-return" onClick={() => handleOpenDecision(selectedSujet, 'DEMANDER_MODIFICATION')}>
                              <div className="prj-big-btn-icon-wrap return"><Icon name="refresh" size={20} /></div>
                              <div className="prj-big-btn-text"><strong>Demander une modification</strong><span>Précisez les corrections attendues pour l’entreprise.</span></div>
                            </button>
                          )}
                          {selectedAllowedActions.has('REJETER') && (
                            <button type="button" className="prj-big-btn-return" onClick={() => handleOpenDecision(selectedSujet, 'RENVOYER')}>
                              <div className="prj-big-btn-icon-wrap return"><Icon name="cornerUpLeft" size={20} /></div>
                              <div className="prj-big-btn-text"><strong>Renvoyer à une étape antérieure</strong><span>Créer une nouvelle occurrence de correction dans la chronologie.</span></div>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div style={{
                          marginTop: '16px',
                          padding: '14px 16px',
                          background: '#f0f7ff',
                          border: '1px solid #bfdbfe',
                          borderRadius: '8px',
                          fontSize: '13px',
                          color: '#0854a0',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px'
                        }}>
                          <Icon name="alertCircle" size={20} />
                          <div>
                            {isSelectedDouble ? (
                              (isEntreprise && selectedSujet.valideParEntreprise) ||
                                ((isClient || isPartenaire) && selectedSujet.valideParTiers) ? (
                                <span>
                                  <strong>Votre validation est enregistrée.</strong> Cette étape attend la validation de l'autre partie pour être définitivement clôturée.
                                </span>
                              ) : (
                                <span>
                                  Cette étape en double validation attend la signature des parties habilitées.
                                </span>
                              )
                            ) : (
                              isEntreprise && selectedStatut === 'EN_COURS'
                                && ['CLIENT', 'PARTENAIRE'].some((role) => (selectedSujet.roleAutorise || '').toUpperCase().includes(role)) ? (
                                <span>
                                  Cette étape est attribuée au <strong>{(selectedSujet.validateur || selectedSujet.roleAutorise || 'Client').toLowerCase()}</strong>, mais ne lui a pas encore été envoyée. Cliquez sur « Soumettre à validation » ; les boutons apparaîtront ensuite dans son espace.
                                </span>
                              ) : (
                                <span>
                                  Cette étape est en attente d'approbation par : <strong>{
                                    (selectedSujet.validateur || selectedSujet.roleAutorise || 'Entreprise')
                                  }</strong>. Vous serez notifié dès la prise de décision.
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      )}

                      {/* Zone de discussion / commentaires préparatoires */}
                      <div className="prj-step-comments-section" style={{ marginTop: '24px' }}>
                        <div className="prj-step-comments-header">
                          <Icon name="message" size={14} />
                          <h5>Notes & échanges préparatoires</h5>
                        </div>
                        <div className="prj-fil" style={{ maxHeight: '200px' }}>
                          {selectedFil.length > 0 ? (
                            selectedFil.map((ev) => (
                              <div key={ev.id} className={`prj-fil-item ${ev.type === 'MESSAGE' ? 'msg' : 'action'}`}>
                                <div className="prj-fil-meta">
                                  <strong>{ev.auteurNom || 'Utilisateur'}</strong>
                                  <span>{ev.auteurRole === 'CLIENT' ? 'Client' : ev.auteurRole === 'PARTENAIRE' ? 'Partenaire' : 'Entreprise'}</span>
                                  <span>{formatFilDate(ev.createdAt)}</span>
                                </div>
                                <div className="prj-fil-body">{ev.contenu}</div>
                              </div>
                            ))
                          ) : (
                            <div className="prj-empty-list" style={{ padding: '16px' }}>Aucune note enregistrée pour le moment.</div>
                          )}
                        </div>

                        <div className="prj-fil-composer" style={{ marginTop: '10px' }}>
                          <textarea
                            rows={2}
                            placeholder="Ajouter une note ou consigner un point d'attention…"
                            value={messageDraft}
                            onChange={(e) => {
                              setSelectedSujetId(selectedSujet.id);
                              setMessageDraft(e.target.value);
                            }}
                          />
                          <button
                            type="button"
                            className="prj-btn-primary-action"
                            style={{ alignSelf: 'flex-end', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                            onClick={() => handleSendMessage(selectedSujet.id)}
                          >
                            <Icon name="send" size={13} />
                            <span>Enregistrer la note</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="prj-empty-list">Sélectionnez une étape dans la chronologie de gauche.</div>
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
        const nextDeadlineDate = project.dateFin;

        // Format date helper
        const fmtDate = (dateStr) => {
          if (!dateStr) return null;
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return dateStr;
          return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        };
        const fmtDayMonth = (dateStr) => {
          if (!dateStr) return { day: '--', month: '---' };
          const d = new Date(`${dateStr}T00:00:00`);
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
                    stroke="#0284c7"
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
                    {!isPartenaire && <tr>
                      <td className="ov-info-label">Client</td>
                      <td className="ov-info-value">{clientName}</td>
                    </tr>}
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
                <div className="ov-card-title">{isPartenaire ? 'Mon projet' : 'Volets actifs'}</div>
                <div className="ov-volets-list">
                  {(project.volets || []).map((v) => {
                    const vPct = getVoletProgress(v);
                    const isClient = v.type === 'CLIENT';
                    const voletName = isPartenaire ? 'Mon volet partenaire' : (isClient ? clientName : (v.partenaireNom || 'Partenaire'));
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
                              {isPartenaire ? 'Avancement' : (currentUser?.role === 'CLIENT' ? 'Mon Volet' : (isClient ? 'Volet client' : 'Volet partenaire'))}
                            </div>
                            <div className="ov-volet-sub">{voletName} · {vPct}%</div>
                          </div>
                        </div>
                        <div className="ov-volet-row-right">
                          <span className="ov-status-pill encours">● {vPct}% validées</span>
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
                <div className="ov-card-title">{isPartenaire ? 'Étapes de mon projet' : 'Étapes du volet client'}</div>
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
                  <div className="ov-empty-msg">Aucune étape définie.</div>
                )}
              </div>

              {/* Next deadline */}
              <div className="ov-card ov-card-deadline">
                <div className="ov-card-title">Échéance du projet</div>
                {nextDeadlineDate ? (
                  <div className="ov-deadline-content">
                    <div className="ov-deadline-date">
                      <div className="ov-deadline-day">{dDay}</div>
                      <div className="ov-deadline-month">{dMonth}</div>
                    </div>
                    <div className="ov-deadline-info">
                      <div className="ov-deadline-title">
                        {nextStep ? `Étape en cours · ${nextStep.nom}` : 'Fin prévue'}
                      </div>
                      <div className="ov-deadline-sub">
                        {isPartenaire ? 'Mon volet partenaire' : `${clientName} · ${clientVoletForOverview?.type === 'CLIENT' ? (isClient ? 'Mon Volet' : 'Volet client') : 'Volet partenaire'}`}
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

      {/* ── Tab: TÂCHES (entreprise) ───────────────────────────── */}
      {activeTab === 'taches' && (() => {
        const todayStr = new Date().toISOString().slice(0, 10);
        const statutMeta = (s) => {
          const v = (s || '').toUpperCase();
          if (v === 'TERMINEE') return { label: 'Terminée', cls: 'cloture' };
          if (v === 'EN_COURS') return { label: 'En cours', cls: 'encours' };
          if (v === 'EN_ATTENTE_VALIDATION') return { label: 'En attente', cls: 'afaire' };
          return { label: 'À faire', cls: 'afaire' };
        };
        const filtered = tasks.filter((t) => {
          if (taskFilter === 'TERMINEES') return t.statut === 'TERMINEE';
          if (taskFilter === 'A_FAIRE') return t.statut === 'A_FAIRE' || t.statut === 'EN_COURS';
          if (taskFilter === 'EN_RETARD') {
            return t.statut !== 'TERMINEE' && t.dateEcheance && t.dateEcheance < todayStr;
          }
          return true;
        });
        const lateCount = tasks.filter(
          (t) => t.statut !== 'TERMINEE' && t.dateEcheance && t.dateEcheance < todayStr
        ).length;

        return (
          <div className="prj-detail-box">
            <div className="prj-detail-box-header">
              <h3 className="prj-detail-box-title">Tâches du projet</h3>
              <button type="button" className="prj-btn-primary-action" onClick={openTaskModal}>
                <Icon name="plus" size={14} />
                <span>Nouvelle tâche</span>
              </button>
            </div>

            <div className="prj-task-filters">
              {[
                { id: 'TOUTES', label: 'Toutes' },
                { id: 'A_FAIRE', label: 'À faire' },
                { id: 'EN_RETARD', label: 'En retard' },
                { id: 'TERMINEES', label: 'Terminées' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`prj-task-filter ${taskFilter === f.id ? 'active' : ''}`}
                  onClick={() => setTaskFilter(f.id)}
                >
                  {f.label}
                  {f.id === 'EN_RETARD' && lateCount > 0 ? ` (${lateCount})` : ''}
                </button>
              ))}
            </div>

            {loadingTasks ? (
              <div className="prj-empty-list">Chargement des tâches...</div>
            ) : filtered.length > 0 ? (
              <div className="prj-tasks-list">
                {taskStatusError && <div className="prj-task-status-error" role="alert">{taskStatusError}<button type="button" aria-label="Fermer" onClick={() => setTaskStatusError('')}><Icon name="close" size={13} /></button></div>}
                {filtered.map((t) => {
                  const meta = statutMeta(t.statut);
                  const isDone = t.statut === 'TERMINEE';
                  const isLate = !isDone && t.dateEcheance && t.dateEcheance < todayStr;
                  return (
                    <div key={t.id} className="prj-task-row">
                      <div className="prj-task-left">
                        <div className="prj-task-info">
                          <span className={`prj-task-title ${isDone ? 'done' : ''}`}>{t.titre}</span>
                          <span className="prj-task-due">
                            Destinataire : {t.voletNom} · Responsable : {t.responsableNom || 'N/D'}
                            {t.dateEcheance ? ` · Échéance : ${t.dateEcheance}` : ''}
                            {t.priorite ? ` · Priorité : ${t.priorite}` : ''}
                          </span>
                          {t.description && (
                            <div style={{ fontSize: '13px', color: '#64748b', marginTop: '3px' }}>
                              {t.description}
                            </div>
                          )}
                          <TaskAttachments taskId={t.id} userId={currentUser?.id} canUpload={!isProjectFrozen} taskStatus={t.statut} projectClosed={isProjectFrozen} onChange={fetchDocuments} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {isLate && <span className="prj-badge-late">En retard</span>}
                        <span className={`prj-task-status-pill ${meta.cls}`}>{meta.label}</span>
                        {isPartenaire && String(t.responsableId) === String(currentUser?.id) && !isProjectFrozen ? (
                          <select className="prj-task-status-select" value={t.statut || 'A_FAIRE'} onChange={(event) => handleUpdateTaskStatus(t.id, event.target.value)} aria-label={`Statut de la tâche ${t.titre}`}>
                            <option value="A_FAIRE">À faire</option><option value="EN_COURS">En cours</option><option value="TERMINEE">Terminée</option>
                          </select>
                        ) : <span className="prj-task-updated-note">Statut mis à jour par le responsable · {t.updatedAt ? formatFilDate(t.updatedAt) : 'date inconnue'}</span>}
                        {userProfil === 'MANAGER' && !isProjectFrozen && (
                          <button type="button" className="prj-task-transition-btn" onClick={() => {
                            setTaskTransition({ id: t.id, statut: t.statut === 'TERMINEE' || t.statut === 'ANNULEE' ? 'EN_COURS' : 'ANNULEE' });
                            setTaskTransitionReason('');
                            setTaskTransitionError('');
                          }}>{t.statut === 'TERMINEE' || t.statut === 'ANNULEE' ? 'Rouvrir' : 'Annuler la tâche'}</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="prj-empty-list">
                Aucune tâche pour ce filtre. Cliquez sur <strong>+ Nouvelle tâche</strong> pour en créer une.
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Tab: MESSAGES (entreprise, par volet) ──────────────── */}
      {activeTab === 'messages' && !isClient && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <div>
              <h3 className="prj-detail-box-title">Messages du projet</h3>
              <p className="prj-detail-box-sub">Un fil de discussion par étape (volet).</p>
            </div>
            {!isPartenaire && (project?.volets?.length || 0) > 0 && (
              <select
                className="prj-msg-volet-select"
                value={messagesVolet?.id || ''}
                onChange={(e) => setMessagesVoletId(Number(e.target.value))}
              >
                {(project?.volets || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.type === 'PARTENAIRE' ? 'Volet partenaire' : 'Volet client'}
                    {v.partenaireNom ? ` — ${v.partenaireNom}` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
          {messagesVolet ? (
            <MessagesVoletPanel
              projetId={effectiveProjectId}
              voletId={messagesVolet.id}
              currentUserId={currentUser?.id}
              isClosed={['CLOTURE', 'TERMINE', 'ARCHIVE'].includes((project?.statut || '').toUpperCase())
                || ['FERME', 'CLOTURE', 'ARCHIVE', 'CLOSED'].includes((messagesVolet?.statut || '').toUpperCase())}
              isAdmin={(currentUser?.profil || '').toUpperCase() === 'ADMIN'}
              isParticipant={isPartenaire}
              title={messagesVolet.type === 'PARTENAIRE' ? 'Fil du volet partenaire' : 'Fil du volet client'}
              subtitle="Communication asynchrone"
              onOpenDocuments={() => setActiveTab('documents')}
            />
          ) : (
            <div className="prj-empty-list">Aucun volet disponible pour ce projet.</div>
          )}
        </div>
      )}

      {/* ── Tab: MEETINGS (Réunions) ───────────────────────────── */}
      {activeTab === 'meetings' && (
        <div className="prj-detail-box">
          <div className="prj-detail-box-header">
            <div>
              <h3 className="prj-detail-box-title">{isPartenaire ? 'Mes réunions du projet' : 'Réunions de coordination du projet'}</h3>
              <p style={{ margin: '3px 0 0', fontSize: '13px', color: '#64748b' }}>
                {isPartenaire ? 'Consultez vos invitations, répondez et retrouvez les comptes rendus.' : 'Clôture automatique à l’échéance et rappels programmés.'}
              </p>
            </div>
            {!isProjectFrozen && !isClient && (
              <button
                type="button"
                className="prj-btn-primary-action"
                onClick={handleOpenCreateMeeting}
              >
                <Icon name="calendar" size={15} />
                <span>Planifier une réunion</span>
              </button>
            )}
          </div>

          {/* Barre d'outils et de filtres (Volet, Statut, Période, Type) */}
          {!isPartenaire && <div className="prj-meetings-toolbar">
            <div className="prj-meetings-filters">
              {/* Filtre Volet */}
              <select
                className="prj-meeting-filter-select"
                value={meetingFilterVolet}
                onChange={(e) => setMeetingFilterVolet(e.target.value)}
              >
                <option value="ALL">Tous les volets</option>
                {project.volets?.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    {v.type === 'CLIENT' ? 'Volet Client' : `Volet Partenaire : ${v.partenaireNom || v.partenaireId}`}
                  </option>
                ))}
              </select>

              {/* Filtre Statut */}
              <select
                className="prj-meeting-filter-select"
                value={meetingFilterStatut}
                onChange={(e) => setMeetingFilterStatut(e.target.value)}
              >
                <option value="ALL">Tous les statuts</option>
                <option value="PLANIFIEE">Planifiée</option>
                <option value="CLOTUREE">Clôturée</option>
                <option value="ANNULEE">Annulée</option>
              </select>

              {/* Filtre Période */}
              <select
                className="prj-meeting-filter-select"
                value={meetingFilterPeriode}
                onChange={(e) => setMeetingFilterPeriode(e.target.value)}
              >
                <option value="ALL">Toutes les périodes</option>
                <option value="UPCOMING">À venir</option>
                <option value="PAST">Passées</option>
              </select>

              {/* Filtre Format / Type */}
              <select
                className="prj-meeting-filter-select"
                value={meetingFilterType}
                onChange={(e) => setMeetingFilterType(e.target.value)}
              >
                <option value="ALL">Tous formats</option>
                <option value="EN_LIGNE">En ligne (Visio)</option>
                <option value="PRESENTIEL">Présentiel</option>
              </select>
              <label className="prj-meeting-sort-label">
                Trier par
                <select className="prj-meeting-filter-select" value={meetingSort} onChange={(e) => setMeetingSort(e.target.value)}>
                  <option value="CREATED_DESC">Création (plus récente)</option>
                  <option value="START_ASC">Réunion (plus proche)</option>
                  <option value="START_DESC">Réunion (plus lointaine)</option>
                </select>
              </label>
            </div>

            <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>
              {meetings.length} réunion{meetings.length > 1 ? 's' : ''} au total
            </span>
          </div>}

          {!isPartenaire && recentlyCreatedMeetingId && !meetings.some((meeting) => meeting.id === recentlyCreatedMeetingId && (
            (meetingFilterVolet === 'ALL' || String(meeting.voletId) === meetingFilterVolet)
            && (meetingFilterStatut === 'ALL' || (meeting.statut || '').toUpperCase() === meetingFilterStatut)
            && (meetingFilterType === 'ALL' || ((meeting.type || '').toUpperCase() === 'PRESENTIEL' ? 'PRESENTIEL' : 'EN_LIGNE') === meetingFilterType)
            && (meetingFilterPeriode === 'ALL'
              || (meetingFilterPeriode === 'UPCOMING' && (meeting.statut || '').toUpperCase() !== 'ANNULEE' && getMeetingEndDate(meeting) > new Date())
              || (meetingFilterPeriode === 'PAST' && ((meeting.statut || '').toUpperCase() === 'ANNULEE' || getMeetingEndDate(meeting) <= new Date())))
          )) && (
              <div className="prj-meeting-filter-notice" role="status">
                La réunion a bien été créée, mais elle est masquée par les filtres actifs.
              </div>
            )}

          {isPartenaire ? (
            <MeetingsCompactList meetings={meetings} loading={loadingMeetings} currentUserId={currentUser?.id} onRespond={handleRespondMeeting} readOnly={isProjectFrozen} />
          ) : loadingMeetings ? (
            <div className="prj-empty-list">Chargement des réunions...</div>
          ) : (() => {
            const now = new Date();
            const filteredMeetings = meetings.filter((m) => {
              if (meetingFilterVolet !== 'ALL' && String(m.voletId) !== meetingFilterVolet) return false;
              if (meetingFilterStatut !== 'ALL' && (m.statut || '').toUpperCase() !== meetingFilterStatut) return false;
              if (meetingFilterType !== 'ALL') {
                const normType = (m.type || '').toUpperCase() === 'PRESENTIEL' ? 'PRESENTIEL' : 'EN_LIGNE';
                if (normType !== meetingFilterType) return false;
              }
              if (meetingFilterPeriode === 'UPCOMING') {
                const end = getMeetingEndDate(m);
                if (!end || end < now || (m.statut || '').toUpperCase() === 'ANNULEE') return false;
              }
              if (meetingFilterPeriode === 'PAST') {
                const end = getMeetingEndDate(m);
                if ((m.statut || '').toUpperCase() !== 'ANNULEE' && (!end || end >= now)) return false;
              }
              return true;
            });

            filteredMeetings.sort((a, b) => {
              if (meetingSort === 'START_ASC') return new Date(a.dateDebut) - new Date(b.dateDebut);
              if (meetingSort === 'START_DESC') return new Date(b.dateDebut) - new Date(a.dateDebut);
              const createdA = a.createdAt ? new Date(a.createdAt).getTime() : Number(a.id) || 0;
              const createdB = b.createdAt ? new Date(b.createdAt).getTime() : Number(b.id) || 0;
              return createdB - createdA;
            });

            if (filteredMeetings.length === 0) {
              return (
                <div className="prj-empty-list">
                  Aucune réunion ne correspond aux filtres sélectionnés.
                </div>
              );
            }

            const isInProgress = (meeting) => {
              const start = meeting.dateDebut ? new Date(meeting.dateDebut) : null;
              const end = getMeetingEndDate(meeting);
              return (meeting.statut || '').toUpperCase() !== 'ANNULEE' && start && start <= now && end && end > now;
            };
            const closed = (meeting) => (meeting.statut || '').toUpperCase() === 'ANNULEE'
              || (getMeetingEndDate(meeting) && getMeetingEndDate(meeting) <= now);
            const groups = [
              { label: 'En cours', items: filteredMeetings.filter(isInProgress) },
              { label: 'À venir', items: filteredMeetings.filter((meeting) => !closed(meeting) && !isInProgress(meeting)) },
              { label: 'Passées', items: filteredMeetings.filter(closed) },
            ];

            return (
              <div className="prj-meeting-groups">
                {groups.map((group) => group.items.length > 0 && (
                  <section className="prj-meeting-group" key={group.label}>
                    <h4 className="prj-meeting-group-title">{group.label}<span>{group.items.length}</span></h4>
                    <div className="prj-tasks-list">
                      {group.items.map((m) => {
                        // Le statut peut être resté CLOTUREE en base après une ancienne
                        // clôture prématurée. Les dates font foi pour afficher les actions.
                        const isPlanifiee = isMeetingPlanned(m);
                        const isAnnulee = (m.statut || '').toUpperCase() === 'ANNULEE';
                        const isInProgressMeeting = isInProgress(m);

                        const isAdminUser = (currentUser?.profil || '').toUpperCase() === 'ADMIN'
                          || (currentUser?.role || '').toUpperCase() === 'ADMIN';
                        const isManagerUser = (currentUser?.profil || '').toUpperCase() === 'MANAGER'
                          || (currentUser?.role || '').toUpperCase() === 'MANAGER';
                        const isAssignedManager = isManagerUser && (project.managerIds || (project.managerId ? [project.managerId] : []))
                          .some((managerId) => String(managerId) === String(currentUser?.id));
                        const isMeetingAuthor = m.auteurId != null && String(m.auteurId) === String(currentUser?.id);
                        const canManage = !isProjectFrozen && !isAnnulee && (isAdminUser || isAssignedManager || isMeetingAuthor);
                        const canEdit = canManage && isPlanifiee;
                        const isExpanded = expandedMeetingId === m.id;

                        return (
                          <div key={m.id} className={`prj-meeting-card ${highlightedMeetingId === m.id ? 'highlighted' : ''} ${closed(m) ? 'finished' : ''}`}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                              <div className="prj-meeting-summary-wrap">
                                <MeetingCardSummary meeting={m} isEnterprise={isEntreprise} inProgress={isInProgressMeeting} />
                                {isAnnulee && m.motifAnnulation && (
                                  <div style={{ fontSize: '13px', color: '#991b1b', marginTop: '5px' }}>
                                    <strong>Motif d’annulation :</strong> {m.motifAnnulation}
                                  </div>
                                )}
                              </div>

                              {/* Actions à droite */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                {(() => {
                                  const me = (m.participants || []).find((p) => String(p.userId) === String(currentUser?.id));
                                  if (!me || !isPlanifiee || isProjectFrozen) return null;
                                  const response = (me.reponse || 'EN_ATTENTE').toUpperCase();
                                  return (
                                    <div className="prj-meeting-rsvp-panel">
                                      <span className={`prj-meeting-rsvp-badge ${response === 'ACCEPTE' ? 'accepted' : response === 'REFUSE' ? 'declined' : 'pending'}`}>
                                        {response === 'ACCEPTE' ? 'Votre réponse : acceptée' : response === 'REFUSE' ? 'Votre réponse : déclinée' : 'Réponse attendue'}
                                      </span>
                                      {response === 'REFUSE' && (
                                        <p className="meeting-refusal-note"><strong>Votre motif :</strong> {me.motifRefus || 'Motif non renseigné.'}</p>
                                      )}
                                      <MeetingResponseActions meetingId={m.id} response={response} onRespond={handleRespondMeeting} />
                                    </div>
                                  );
                                })()}

                                <button
                                  type="button"
                                  className="prj-btn-outline"
                                  style={{ fontSize: '13px', padding: '4px 10px' }}
                                  onClick={() => setExpandedMeetingId(isExpanded ? null : m.id)}
                                >
                                  <span>{isExpanded ? 'Réduire' : 'Détails & CR'}</span>
                                </button>

                                {canEdit && (
                                  <button
                                    type="button"
                                    className="prj-btn-outline"
                                    style={{ fontSize: '13px', padding: '4px 10px', color: '#0284c7', borderColor: '#bae6fd' }}
                                    onClick={() => handleOpenEditMeeting(m)}
                                    title="Modifier la réunion"
                                  >
                                    Modifier
                                  </button>
                                )}

                                {canEdit && (
                                  <button
                                    type="button"
                                    className="prj-btn-outline"
                                    style={{ fontSize: '13px', padding: '4px 8px', color: '#dc2626', borderColor: '#fecaca' }}
                                    onClick={() => { setCancellingMeetingId(m.id); setCancellationReason(''); }}
                                    title="Annuler la réunion"
                                  >
                                    Annuler
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Description courte si présente */}
                            {m.description && !isExpanded && (
                              <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px' }}>
                                {m.description}
                              </div>
                            )}

                            {/* Panneau de détail dépliable : Participants & Réponses + Compte-rendu */}
                            {isExpanded && (
                              <div className="prj-meeting-detail-card">
                                {m.description && (
                                  <div style={{ marginBottom: '12px' }}>
                                    <strong style={{ color: '#334155', display: 'block', marginBottom: '2px' }}>Ordre du jour :</strong>
                                    <p style={{ margin: 0, color: '#475569', whiteMount: 'pre-wrap' }}>{m.description}</p>
                                  </div>
                                )}

                                {/* Participants et leurs réponses (Règle 6) */}
                                <div style={{ marginBottom: '14px' }}>
                                  <strong style={{ color: '#334155', display: 'block', marginBottom: '4px' }}>
                                    Participants invités ({m.participants?.length || 0}) :
                                  </strong>
                                  <div className="prj-participants-chips">
                                    {m.participants?.map((p) => {
                                      const st = (p.reponse || 'EN_ATTENTE').toUpperCase();
                                      const chipCls = st === 'ACCEPTE' ? 'accept' : (st === 'REFUSE' ? 'refuse' : 'pending');
                                      const repLabel = st === 'ACCEPTE' ? 'Accepté' : (st === 'REFUSE' ? 'Refusé' : 'En attente');
                                      return (
                                        <span key={p.userId} className={`prj-participant-chip ${chipCls}`}>
                                          <span>{p.prenom} {p.nom}</span>
                                          <strong>· {repLabel}</strong>
                                          {st === 'REFUSE' && (
                                            <small className="meeting-refusal-note"><strong>Motif :</strong> {p.motifRefus || 'Motif non renseigné.'}</small>
                                          )}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Compte-rendu de réunion (Règle 3 & 7) */}
                                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
                                  <strong style={{ color: '#0f172a', display: 'block', marginBottom: '4px' }}>
                                    Compte rendu de la réunion
                                  </strong>

                                  {m.compteRendu ? (
                                    <div className="prj-meeting-cr-box">
                                      {m.compteRendu}
                                    </div>
                                  ) : (
                                    <p style={{ fontSize: '13px', color: '#94a3b8', fontStyle: 'italic', margin: '4px 0' }}>
                                      Aucun compte rendu rédigé pour le moment.
                                    </p>
                                  )}

                                  <MeetingMinutesFiles
                                    meetingId={m.id}
                                    canUpload={!isProjectFrozen && !isAnnulee && canManage}
                                  />

                                  {/* Formulaire d'ajout / mise à jour du compte rendu (réservé à l'auteur ou Admin) */}
                                  {!isProjectFrozen && !isAnnulee && canManage && (
                                    <div style={{ marginTop: '10px' }}>
                                      <textarea
                                        rows={3}
                                        placeholder="Rédigez ou complétez le compte rendu de réunion..."
                                        value={compteRenduDrafts[m.id] !== undefined ? compteRenduDrafts[m.id] : (m.compteRendu || '')}
                                        onChange={(e) => setCompteRenduDrafts({ ...compteRenduDrafts, [m.id]: e.target.value })}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: '13px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                                      />
                                      <button
                                        type="button"
                                        className="prj-btn-primary-action"
                                        style={{ marginTop: '6px', fontSize: '13px', padding: '5px 12px' }}
                                        disabled={savingCompteRendu}
                                        onClick={() => handleSaveCompteRendu(m.id)}
                                      >
                                        {savingCompteRendu ? 'Enregistrement...' : 'Enregistrer le compte-rendu'}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            );
          })()}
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
          <DocumentFilters filters={documentFilters} onChange={setDocumentFilters} onReset={() => setDocumentFilters({ q: '', projetId: '', du: '', au: '', origine: '', tacheId: '', deposePar: '', type: '', size: '', sujetId: '', tri: 'RECENT', page: 0 })} projects={[project]} tasks={tasks} steps={[...new Set(documents.map(d => d.sujetId).filter(Boolean))].map(id => ({ id, nom: `Étape ${id}` }))} clients={project?.clientId ? [{ id: project.clientId, nom: project.clientNom || 'Client' }] : []} showClient showTask={false} />
          <div className="prj-doc-result-count">{documentTotal} résultat{documentTotal > 1 ? 's' : ''}</div>
          {documentError && <div className="prj-task-status-error" role="alert">{documentError}<button type="button" onClick={fetchDocuments}>Réessayer</button></div>}
          {loadingDocuments ? <div className="ui-skeleton prj-doc-skeleton" /> : documents.length > 0 ? <>
            <div className="prj-doc-table-wrap"><table className="prj-table"><thead><tr>{['Nom', 'Projet', 'Origine', 'Déposé par', 'Date', 'Taille', 'Actions'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{documents.map(doc => <tr key={`${doc.resourceType || 'DOC'}-${doc.id}`}>
              <td><span className="prj-doc-table-name"><Icon name="file" size={15} />{doc.nom}</span></td><td>{doc.projetNom || project?.nom}</td><td><span className="ui-badge">{doc.origine === 'DEMANDE' ? 'Demande' : doc.origine === 'TACHE' ? 'Tâche' : 'Projet'}</span></td><td>{doc.deposeParNom || 'Utilisateur'}</td><td>{doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('fr-FR') : '—'}</td><td>{doc.taille ? `${Math.max(1, Math.round(doc.taille / 1024))} Ko` : '—'}</td><td><div className="prj-doc-actions"><button type="button" className="ui-button ui-button--ghost ui-button--sm" onClick={() => handleDownloadDoc(doc)}>Télécharger</button><button type="button" className="ui-button ui-button--ghost ui-button--sm" disabled={!isDocumentPreviewable(doc)} onClick={() => previewDocument(doc)}>Aperçu</button>{doc.resourceType !== 'DEMANDE' && !(doc.tacheId && tasks.some(t => String(t.id) === String(doc.tacheId) && ['TERMINEE', 'ANNULEE'].includes(String(t.statut).toUpperCase()))) && !isProjectFrozen && <button type="button" className="ui-button ui-button--ghost ui-button--sm" onClick={() => handleDeleteDoc(doc.id)}>Supprimer</button>}</div></td>
            </tr>)}</tbody></table></div>
            <div className="prj-doc-pagination"><button type="button" className="ui-button ui-button--secondary ui-button--sm" disabled={documentFilters.page <= 0} onClick={() => setDocumentFilters(p => ({ ...p, page: p.page - 1 }))}>Précédent</button><span>Page {documentFilters.page + 1} · {documentTotal} résultats</span><button type="button" className="ui-button ui-button--secondary ui-button--sm" disabled={(documentFilters.page + 1) * 20 >= documentTotal} onClick={() => setDocumentFilters(p => ({ ...p, page: p.page + 1 }))}>Suivant</button></div>
          </> : <div className="ui-empty"><h3>Aucun document pour ces filtres</h3><p>Réinitialisez ou ajustez les critères pour afficher les documents.</p></div>}
          {documentPreview && <div className="ui-modal-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) closePreview() }}><section className="ui-modal" role="dialog" aria-modal="true"><header className="ui-modal-head"><h2>{documentPreview.name}</h2></header><div className="ui-modal-body">{documentPreview.type.startsWith('image/') ? <img className="ui-document-preview-image" src={documentPreview.url} alt={documentPreview.name} /> : <iframe className="ui-document-preview-frame" src={documentPreview.url} title={documentPreview.name} />}</div><footer className="ui-modal-foot"><button type="button" className="ui-button ui-button--secondary" onClick={closePreview}>Fermer</button></footer></section></div>}
        </div>
      )}

      {activeTab === 'lifecycle' && project && (
        <ProjectLifecyclePanel project={project} currentUser={currentUser} onProjectClosed={refreshProjectAfterClosure} />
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
                const relative = item.createdAt ? new Intl.RelativeTimeFormat('fr', { numeric: 'auto' }).format(Math.round((new Date(item.createdAt) - Date.now()) / 86400000), 'day') : 'Date inconnue';
                return (
                  <div key={item.id} className="prj-history-item">
                      <div className="prj-history-time" title={dateStr}>{relative}</div>
                    <div className="prj-history-content">
                      <div className="prj-history-action">
                        <Icon name="clock" size={14} /> {item.description || item.resume || 'Action enregistrée'}
                      </div>
                      <div className="prj-history-desc">
                        {item.utilisateurRoleLabel ? `${item.utilisateurRoleLabel} · ` : ''}
                        <strong>{item.utilisateurNom || 'Système'}</strong>
                        {item.utilisateurEmail ? ` (${item.utilisateurEmail})` : ''}
                      </div>
                      {(item.detail || item.details) && <details className="audit-detail"><summary>Détail</summary><p>{item.detail || item.details}</p></details>}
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

      {isMeetingModalOpen && <MeetingForm
        mode="project" project={project} data={newMeetingData} voletType={isPartenaire ? 'PARTENAIRE' : undefined}
        onChange={setNewMeetingData} onSubmit={handleSaveMeeting}
        onCancel={() => { setIsMeetingModalOpen(false); setEditingMeetingId(null); }}
        loading={isSubmittingMeeting} editing={Boolean(editingMeetingId)}
        ongoing={isMeetingOngoing} warning={dateTimeWarning}
        currentUser={currentUser} defaultAddress={currentUser?.adresseEntreprise}
      />}


      {cancellingMeetingId && (
        <div className="prj-modal-backdrop" onClick={() => setCancellingMeetingId(null)}>
          <div className="prj-detail-modal-card" role="dialog" aria-modal="true" aria-labelledby="meeting-cancel-title" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3 id="meeting-cancel-title">Annuler la réunion</h3>
              <button type="button" className="prj-detail-modal-close-btn" onClick={() => setCancellingMeetingId(null)}><Icon name="close" size={13} /></button>
            </div>
            <form onSubmit={handleDeleteMeeting}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label htmlFor="meeting-cancellation-reason">Motif d’annulation *</label>
                  <textarea id="meeting-cancellation-reason" required rows="4" maxLength="1000" value={cancellationReason} onChange={(e) => setCancellationReason(e.target.value)} placeholder="Indiquez pourquoi cette réunion est annulée." />
                </div>
              </div>
              <div className="prj-detail-modal-footer">
                <button type="button" className="prj-btn-outline" onClick={() => setCancellingMeetingId(null)}>Retour</button>
                <button type="submit" className="prj-btn-primary-action" disabled={!cancellationReason.trim()}>Confirmer l’annulation</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Nouvelle tâche ──────────────────────────────── */}
      {isTaskModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsTaskModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>Nouvelle tâche</h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsTaskModalOpen(false)}
              ><Icon name="close" size={13} /></button>
            </div>
            <form onSubmit={handleCreateTask}>
              <div className="prj-detail-modal-body-pad">
                {taskAttachmentError && <div className="prj-task-status-error" role="alert">{taskAttachmentError}</div>}
                <div>
                  <label>Destinataire *</label>
                  <select
                    value={taskForm.voletId}
                    onChange={(e) => setTaskForm({ ...taskForm, voletId: e.target.value })}
                  >
                    <option value="">-- Sélectionner un destinataire --</option>
                    {project.volets?.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.type === 'CLIENT'
                          ? `Client : ${clientName}`
                          : `Partenaire : ${v.partenaireNom || v.partenaireId}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label>Responsable (interlocuteur du volet)</label>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={(() => {
                      const v = project.volets?.find((x) => String(x.id) === String(taskForm.voletId));
                      if (!v) return '';
                      return v.type === 'CLIENT' ? clientName : (v.partenaireNom || 'Partenaire');
                    })()}
                    placeholder="Déduit du destinataire"
                  />
                </div>

                <div>
                  <label>Intitulé de la tâche *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Fournir les documents administratifs"
                    value={taskForm.titre}
                    onChange={(e) => setTaskForm({ ...taskForm, titre: e.target.value })}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label>Échéance</label>
                    <input
                      type="date"
                      value={taskForm.dateEcheance}
                      onChange={(e) => setTaskForm({ ...taskForm, dateEcheance: e.target.value })}
                    />
                  </div>
                  <div>
                    <label>Priorité</label>
                    <select
                      value={taskForm.priorite}
                      onChange={(e) => setTaskForm({ ...taskForm, priorite: e.target.value })}
                    >
                      <option value="BASSE">Basse</option>
                      <option value="NORMALE">Normale</option>
                      <option value="HAUTE">Haute</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label>Description</label>
                  <textarea
                    rows={3}
                    placeholder="Détail de la tâche..."
                    value={taskForm.description}
                    onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                  />
                </div>

                <FileDropzone file={taskForm.file} onChange={(file) => setTaskForm({ ...taskForm, file })} />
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
                  disabled={isSubmittingTask || !taskForm.voletId}
                >
                  {isSubmittingTask ? 'Envoi…' : pendingTaskAttachment ? 'Réessayer le fichier' : 'Créer la tâche'}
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
              ><Icon name="close" size={13} /></button>
            </div>
            <form onSubmit={handleUploadDoc}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Fichier à téléverser *</label>
                  <FileDropzone file={selectedDocFile} onChange={setSelectedDocFile} />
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
                  disabled={isUploadingDoc || !selectedDocFile}
                >
                  {isUploadingDoc ? 'Téléversement...' : 'Téléverser le document'}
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
                {decisionAction === 'APPROUVER' && 'Valider l’étape'}
                {decisionAction === 'REFUSER' && 'Refuser l’étape'}
                {decisionAction === 'DEMANDER_MODIFICATION' && 'Demander une modification'}
                {decisionAction === 'RENVOYER' && 'Renvoyer à une étape précédente'}
                {decisionAction === 'ROUVRIR' && 'Réouverture de l’étape'}
                {decisionAction === 'SOUMETTRE_VALIDATION' && 'Soumettre à validation'}
              </h3>
              <button
                type="button"
                className="prj-detail-modal-close-btn"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="prj-detail-modal-body-pad">
              <p style={{ margin: 0, fontSize: '13.5px', color: '#475569' }}>
                {decisionAction === 'APPROUVER' && `Confirmez-vous l'approbation de l'étape « ${selectedStepForDecision.nom} » ? Le statut sera marqué comme validé et l'étape suivante sera débloquée.`}
                {(decisionAction === 'REFUSER' || decisionAction === 'DEMANDER_MODIFICATION') && `L'étape « ${selectedStepForDecision.nom} » reviendra à l'entreprise pour correction. Un motif obligatoire sera conservé dans l'historique.`}
                {decisionAction === 'RENVOYER' && `Sélectionnez l'étape cible antérieure. Une nouvelle ligne d'étape [Réouverture #N] sera créée dans la chronologie sans altérer le passé.`}
                {decisionAction === 'ROUVRIR' && `Une nouvelle occurrence de réouverture sera ajoutée sous « ${selectedStepForDecision.nom} » dans la chronologie.`}
              </p>

              {/* Sélection de l'étape cible si RENVOYER */}
              {decisionAction === 'RENVOYER' && (
                <div>
                  <label>Étape cible du renvoi *</label>
                  <select
                    value={targetStepIdForRenvoi}
                    onChange={(e) => setTargetStepIdForRenvoi(e.target.value)}
                    required
                  >
                    <option value="">-- Choisir l'étape précédente --</option>
                    {previousStepsForRenvoi.map((prevStep) => (
                      <option key={prevStep.id} value={prevStep.id}>
                        Étape {prevStep.ordre} : {prevStep.nom} ({prevStep.statut})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label>
                  {(decisionAction === 'ROUVRIR' || decisionAction === 'REFUSER' || decisionAction === 'DEMANDER_MODIFICATION' || decisionAction === 'RENVOYER')
                    ? 'Motif explicatif obligatoire *'
                    : 'Commentaire de validation (optionnel)'}
                </label>
                <textarea
                  rows={3}
                  required={decisionAction === 'ROUVRIR' || decisionAction === 'REFUSER' || decisionAction === 'DEMANDER_MODIFICATION' || decisionAction === 'RENVOYER'}
                  placeholder={
                    decisionAction === 'RENVOYER'
                      ? 'Ex: Ajustements requis suite aux tests fonctionnels…'
                      : decisionAction === 'REFUSER' || decisionAction === 'DEMANDER_MODIFICATION'
                        ? 'Ex: Livrables non conformes au cahier des charges…'
                        : decisionAction === 'ROUVRIR'
                          ? 'Ex: Nouvelle contrainte technique nécessitant révision…'
                          : 'Commentaire optionnel pour le récapitulatif…'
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
                className={
                  decisionAction === 'APPROUVER'
                    ? 'prj-btn-step-validate'
                    : decisionAction === 'REFUSER' || decisionAction === 'DEMANDER_MODIFICATION'
                      ? 'prj-btn-step-reject'
                      : 'prj-btn-primary-action'
                }
                disabled={isSubmittingDecision}
                onClick={handleSubmitDecision}
              >
                {isSubmittingDecision
                  ? 'Traitement...'
                  : decisionAction === 'APPROUVER'
                    ? 'Confirmer la validation'
                    : decisionAction === 'REFUSER' || decisionAction === 'DEMANDER_MODIFICATION'
                      ? 'Confirmer et envoyer à correction'
                      : decisionAction === 'RENVOYER'
                        ? 'Confirmer le renvoi'
                        : decisionAction === 'ROUVRIR'
                          ? 'Confirmer la réouverture'
                          : 'Valider'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isSujetModalOpen && (
        <div className="prj-modal-backdrop" onClick={() => setIsSujetModalOpen(false)}>
          <div className="prj-detail-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header">
              <h3>{editingWorkflowStepId ? 'Modifier une étape non franchie' : 'Nouvelle étape'}</h3>
              <button type="button" className="prj-detail-modal-close-btn" onClick={() => setIsSujetModalOpen(false)}><Icon name="close" size={14} /></button>
            </div>
            <form onSubmit={handleCreateSujet}>
              <div className="prj-detail-modal-body-pad">
                <div>
                  <label>Intitulé de l'étape *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Validation des plans électriques"
                    value={newSujetNom}
                    onChange={(e) => setNewSujetNom(e.target.value)}
                  />
                </div>
                <div>
                  <label>Description (facultative)</label>
                  <textarea rows="2" value={newSujetDescription} onChange={(e) => setNewSujetDescription(e.target.value)} />
                </div>
                {editingWorkflowStepId && (
                  <div>
                    <label>Ordre dans les étapes restantes</label>
                    <input type="number" min="1" value={newSujetOrder} onChange={(e) => setNewSujetOrder(e.target.value)} />
                  </div>
                )}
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
                  {isSubmittingSujet ? 'Enregistrement...' : (editingWorkflowStepId ? 'Enregistrer les modifications' : 'Créer l’étape')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {taskTransition && (
        <div className="prj-modal-backdrop" role="presentation" onClick={() => setTaskTransition(null)}>
          <section className="prj-detail-modal-card" role="dialog" aria-modal="true" aria-labelledby="task-transition-title" onClick={(e) => e.stopPropagation()}>
            <div className="prj-detail-modal-header"><h3 id="task-transition-title">{taskTransition.statut === 'ANNULEE' ? 'Annuler la tâche' : 'Rouvrir la tâche'}</h3></div>
            <div className="prj-detail-modal-body-pad">
              <label htmlFor="task-transition-reason">Motif {taskTransition.statut === 'EN_COURS' ? '(obligatoire)' : '(facultatif)'}</label>
              <textarea id="task-transition-reason" value={taskTransitionReason} onChange={(e) => setTaskTransitionReason(e.target.value)} />
              {taskTransitionError && <p role="alert">{taskTransitionError}</p>}
            </div>
            <div className="prj-detail-modal-footer">
              <button type="button" className="prj-btn-outline" onClick={() => setTaskTransition(null)}>Annuler</button>
              <button type="button" className="prj-btn-primary-action" disabled={taskTransition.statut === 'EN_COURS' && !taskTransitionReason.trim()} onClick={submitTaskTransition}>Confirmer</button>
            </div>
          </section>
        </div>
      )}
      <WorkflowModelCreateModal
        isOpen={isWorkflowCreateModalOpen}
        onClose={() => setIsWorkflowCreateModalOpen(false)}
        onCreated={handleWorkflowModelCreated}
      />
    </div>
  );
}
