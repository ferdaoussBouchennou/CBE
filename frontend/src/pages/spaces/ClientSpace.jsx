// src/pages/spaces/ClientSpace.jsx
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import MeetingResponseActions from '../../components/MeetingResponseActions';
import MeetingJoinLink from '../../components/MeetingJoinLink';
import ClientSidebar from '../../components/ClientSidebar';
import ClientProjectDetail from '../projects/client/ClientProjectDetail';
import ClientAddRequestForm from '../../components/ClientAddRequestForm';
import { getEffectiveMeetingStatus, isMeetingClosedOrEnded, parseMeetingDate } from '../../utils/meetings';
import {Button,Badge,FormField,Select,Toolbar,EmptyState,Skeleton,Modal,Toast} from '../../components/ui';
import NetworkBanner from '../../components/ui/NetworkBanner';
import DocumentFilters from '../../components/ui/DocumentFilters';
import { createDocumentPreview, isDocumentPreviewable } from '../../components/ui/documentPreview';
import '../../styles/tokens.css';
import './ClientSpace.css';

// Helper: map raw reunion from backend to display format
function mapReunion(r, userId) {
  const zone = r.timeZone || 'Africa/Casablanca';
  const d = r.dateDebut ? parseMeetingDate(r.dateDebut, zone) : new Date();
  const day = d.toLocaleDateString('fr-FR', { day: 'numeric', timeZone: zone });
  const month = d.toLocaleDateString('fr-FR', { month: 'short', timeZone: zone }).toUpperCase().replace('.', '');
  const startTime = r.dateDebut
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: zone })
    : '10:00';
  const endTime = r.dateFin
    ? parseMeetingDate(r.dateFin, zone).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: zone })
    : '11:00';
  const me = (r.participants || []).find((p) => String(p.userId) === String(userId));
  return {
    id: r.id,
    day,
    month,
    time: `${startTime} - ${endTime}`,
    titre: r.titre,
    description: r.description,
    compteRendu: r.compteRendu,
    type: r.type,
    lieuNom: r.lieuNom,
    lieuAdresse: r.lieuAdresse,
    lieuVille: r.lieuVille,
    lieuComplement: r.lieuComplement,
    subtitle: r.projetNom || 'Projet',
    participantInit: (r.auteurNom?.[0] || 'C').toUpperCase(),
    participantNom: r.auteurNom || 'Manager CBE',
    statut: getEffectiveMeetingStatus(r),
    lienVisio: r.lienVisio,
    dateDebut: r.dateDebut,
    dateFin: r.dateFin,
    maReponse: me?.reponse || null,
    motifRefus: me?.motifRefus || null,
    motifAnnulation: r.motifAnnulation || null,
    timeZone: zone,
    auteurNom: r.auteurNom,
    participants: r.participants || [],
  };
}

function buildCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  const startOffset = (firstDay + 6) % 7;
  const cells = [];
  for (let i = startOffset - 1; i >= 0; i -= 1) cells.push({ day: daysInPrevMonth - i, otherMonth: true });
  for (let day = 1; day <= daysInMonth; day += 1) cells.push({ day, otherMonth: false });
  while (cells.length % 7 !== 0) cells.push({ day: cells.length - daysInMonth - startOffset + 1, otherMonth: true });
  return cells;
}

function formatFileSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

const DEFAULT_NOTIFICATION_PREFERENCES = { ETAPE: true, MESSAGE: true, REUNION: true, TACHE: true, DEMANDE: true };
const NOTIFICATION_PREFERENCE_ITEMS = [
  ['ETAPE', 'Étape à valider'], ['MESSAGE', 'Nouveau message'], ['REUNION', 'Invitation à une réunion'],
  ['TACHE', 'Tâche assignée'], ['DEMANDE', 'Réponse à une demande'],
];

function formatProfileDate(value) {
  if (!value) return 'Non renseignée';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Non renseignée' : date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}

export default function ClientSpace({ user, onLogout, onUserUpdated }) {
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).has('meetingId') ? 'reunions' : 'projets');
  const [projects, setProjects] = useState([]);
  const [reunions, setReunions] = useState([]);
  const [demandes, setDemandes] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reunionsLoading, setReunionsLoading] = useState(true);
  const [meetingTab, setMeetingTab] = useState('upcoming');
  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [demandesLoading, setDemandesLoading] = useState(true);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentTotal,setDocumentTotal]=useState(0);
  const [documentError,setDocumentError]=useState('');
  const [documentPreview,setDocumentPreview]=useState(null);
  const [documentFilters,setDocumentFilters]=useState({q:'',projetId:'',du:'',au:'',origine:'',tacheId:'',deposePar:'',type:'',size:'',sujetId:'',tri:'RECENT',page:0});
  const [selectedProject, setSelectedProject] = useState(null);
  const [selectedProjectTab, setSelectedProjectTab] = useState('avancement');
  const [ajoutOrigin, setAjoutOrigin] = useState('projets');
  const [notifOpen, setNotifOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const notify = useCallback((message, type = 'error') => setToast({ message, type }), []);
  const dismissToast = useCallback(() => setToast(null), []);

  // Filters & View mode
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tous');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [viewMode, setViewMode] = useState('grid');

  // Filtres de la page « Mes demandes »
  const [demandeTypeFilter, setDemandeTypeFilter] = useState('TOUS');
  const [demandeStatusFilter, setDemandeStatusFilter] = useState('TOUS');
  const [expandedDemandeId, setExpandedDemandeId] = useState(null);

  // Calendar & Meetings state

  // Modals
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Meeting form
  const [newMeetingData, setNewMeetingData] = useState({
    projetId: '',
    titre: '',
    description: '',
    dateDebut: '',
    dateFin: '',
    type: 'EN_LIGNE',
    lienVisio: '',
    lieuNom: '',
    lieuAdresse: '',
    lieuVille: '',
    lieuComplement: '',
    rappelMinutes: 60,
  });
  const [submittingMeeting, setSubmittingMeeting] = useState(false);

  // Profile form
  const [profileData, setProfileData] = useState({
    prenom: user?.prenom || '',
    nom: user?.nom || '',
    telephone: user?.telephone || '',
  });
  const [profileInfo, setProfileInfo] = useState(user || {});
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState('');
  const [notificationPreferences, setNotificationPreferences] = useState(DEFAULT_NOTIFICATION_PREFERENCES);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [passwordVisibility, setPasswordVisibility] = useState({ current: false, next: false, confirm: false });
  const [passwordFieldError, setPasswordFieldError] = useState({ current: '', next: '', confirm: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwordData, setPasswordData] = useState({
    motDePasseActuel: '',
    nouveauMotDePasse: '',
    confirmation: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);

  const loadClientProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileLoadError('');
    try {
      const response = await api.get('/auth/me');
      const info = response.data || {};
      setProfileInfo(info);
      setProfileData({ prenom: info.prenom || '', nom: info.nom || '', telephone: info.telephone || '' });
      setNotificationPreferences({ ...DEFAULT_NOTIFICATION_PREFERENCES, ...(info.preferencesNotifications || {}) });
    } catch (error) {
      setProfileLoadError(error.response?.data?.error || 'Les informations du profil ne peuvent pas être chargées.');
      setProfileInfo(user || {});
    } finally {
      setProfileLoading(false);
    }
  }, [user]);

  useEffect(() => { loadClientProfile(); }, [loadClientProfile]);

  const filterRef = useRef(null);
  const userMenuRef = useRef(null);
  const notifRef = useRef(null);

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setShowFilterMenu(false);
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ── Fetch real client projects from DB ─────────────────────────
  const fetchClientProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/projects');
      setProjects(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if(err.response)setProjects([]);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Fetch real client meetings from DB ─────────────────────────
  const fetchClientReunions = useCallback(async () => {
    try {
      setReunionsLoading(true);
      let data = [];
      let networkFailed=false;
      try {
        const res = await api.get('/reunions');
        data = Array.isArray(res.data) ? res.data : [];
      } catch (err) {
        networkFailed=!err.response;
      }

      // Fallback per project so meetings remain visible if the global endpoint
      // is stale or returns an empty list while a project already has meetings.
      if (networkFailed) return;
      if (data.length === 0) {
        try {
          const projectsResponse = await api.get('/projects');
          const clientProjects = Array.isArray(projectsResponse.data) ? projectsResponse.data : [];
          const results = await Promise.allSettled(clientProjects.map((project) => api.get(`/reunions/projet/${project.id}`)));
          data = results.flatMap((result) => result.status === 'fulfilled' && Array.isArray(result.value.data) ? result.value.data : []);
        } catch (err) {
          if(err.response)setReunions([]);
        }
      }
      setReunions(data.map((r) => mapReunion(r, user?.id)));
    } catch (err) {
      if(err.response)setReunions([]);
    } finally {
      setReunionsLoading(false);
    }
  }, [user?.id]);

  const fetchClientDemandes = useCallback(async () => {
    try {
      setDemandesLoading(true);
      const res = await api.get('/demandes');
      setDemandes(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement demandes client:', err);
      setDemandes([]);
    } finally {
      setDemandesLoading(false);
    }
  }, []);

  const fetchClientDocuments = useCallback(async () => {
    try {
      setDocumentsLoading(true);
      setDocumentError('');
      const params={page:documentFilters.page,taille:20,tri:documentFilters.tri};
      for(const key of ['q','projetId','du','au','origine','tacheId','deposePar','type','sujetId'])if(documentFilters[key])params[key]=documentFilters[key];
      if(documentFilters.size==='LT1')params.tailleMax=1024*1024-1;
      if(documentFilters.size==='1_5'){params.tailleMin=1024*1024;params.tailleMax=5*1024*1024;}
      if(documentFilters.size==='GT5')params.tailleMin=5*1024*1024+1;
      const res = await api.get('/documents',{params});
      setDocuments(Array.isArray(res.data?.items)?res.data.items:Array.isArray(res.data)?res.data:[]);
      setDocumentTotal(Number(res.data?.total)||0);
    } catch (err) {
      setDocumentError(err.response?.data?.error||'Impossible de charger les documents.');
    } finally {
      setDocumentsLoading(false);
    }
  }, [documentFilters]);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if(err.response)setNotifications([]);
    }
  }, []);

  useEffect(() => {
    fetchClientProjects();
    fetchClientReunions();
    fetchClientDemandes();
    fetchNotifications();

    // Polling temps réel toutes les 15 secondes pour les notifications et réunions
    const interval = setInterval(() => {
      fetchNotifications();
      fetchClientReunions();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchClientProjects, fetchClientReunions, fetchClientDemandes, fetchNotifications]);

  useEffect(() => {
    if (activeTab === 'documents') fetchClientDocuments();
  }, [activeTab, fetchClientDocuments]);

  useEffect(() => {
    setProfileData({
      prenom: user?.prenom || '',
      nom: user?.nom || '',
      telephone: user?.telephone || '',
    });
  }, [user]);

  // ── Create a meeting (real API) ─────────────────────────────────
  const handleCreateMeeting = async (e) => {
    e.preventDefault();
    if (!newMeetingData.titre.trim() || !newMeetingData.projetId || !newMeetingData.dateDebut) {
      notify('Veuillez renseigner le projet, le titre et la date.');
      return;
    }
    if (new Date(newMeetingData.dateDebut).getTime() < Date.now()) {
      notify("L'heure de début doit être dans le futur.");
      return;
    }
    if (newMeetingData.dateFin && new Date(newMeetingData.dateFin) <= new Date(newMeetingData.dateDebut)) {
      notify("L'heure de fin doit être postérieure à l'heure de début.");
      return;
    }
    try {
      setSubmittingMeeting(true);
      await api.post('/reunions', {
        projetId: Number(newMeetingData.projetId),
        voletType: 'CLIENT',
        titre: newMeetingData.titre.trim(),
        description: newMeetingData.description.trim(),
        dateDebut: newMeetingData.dateDebut,
        dateFin: newMeetingData.dateFin || null,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Casablanca',
        timeZoneOffsetMinutes: new Date().getTimezoneOffset(),
        lienVisio: newMeetingData.lienVisio.trim(),
        type: newMeetingData.type,
        lieuNom: newMeetingData.lieuNom.trim(),
        lieuAdresse: newMeetingData.lieuAdresse.trim(),
        lieuVille: newMeetingData.lieuVille.trim(),
        lieuComplement: newMeetingData.lieuComplement.trim(),
        rappelMinutes: Number(newMeetingData.rappelMinutes) || 60,
      });
      setIsMeetingModalOpen(false);
      setNewMeetingData({ projetId: '', titre: '', description: '', dateDebut: '', dateFin: '', type: 'EN_LIGNE', lienVisio: '', lieuNom: '', lieuAdresse: '', lieuVille: '', lieuComplement: '', rappelMinutes: 60 });
      notify('La réunion est planifiée et les managers du projet ont été invités.', 'success');
      await fetchClientReunions();
      await fetchNotifications();
    } catch (err) {
      console.error('Erreur planification réunion:', err);
      notify(err.response?.data?.error || 'Erreur lors de la planification.');
    } finally {
      setSubmittingMeeting(false);
    }
  };

  const handleProjectUpdated = useCallback((updated) => {
    // Une réponse réseau tardive du détail ne doit pas le rouvrir après
    // une navigation vers un autre onglet.
    setSelectedProject((current) => (
      current && String(current.id) === String(updated.id) ? updated : current
    ));
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  // Ouvre la page complète « Nouvelle demande » (réservée aux nouveaux projets)
  // en mémorisant la page d'origine pour le bouton Annuler.
  const openNewProjectRequest = useCallback((origin) => {
    setAjoutOrigin(origin);
    setSelectedProject(null);
    setActiveTab('ajout');
  }, []);

  // Navigation par état : un clic dans la sidebar ferme le détail projet
  // et affiche la page choisie (pas de React Router).
  const handleSelectTab = useCallback((tab) => {
    setSelectedProject(null);
    setActiveTab(tab);
  }, []);

  const handleRespondMeeting = async (meetingId, reponse, motif = null) => {
    try {
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse, motif });
      await fetchClientReunions();
      await fetchNotifications();
      return true;
    } catch (err) {
      notify(err.response?.data?.error || 'Impossible d’enregistrer votre réponse.');
      return false;
    }
  };

  const handleDownloadDocument = async (doc) => {
    try {
      const res = doc.resourceType==='DEMANDE'
        ? await api.get(`/demandes/${doc.demandeId}/pieces-jointes/${doc.pieceJointeId}/telechargement`,{responseType:'blob'})
        : await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.nom || 'document');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      notify('Erreur lors du téléchargement.');
    }
  };

  const setDocFilter=(key,value)=>setDocumentFilters(previous=>({...previous,[key]:value,page:0}));
  const resetDocFilters=()=>setDocumentFilters({q:'',projetId:'',du:'',au:'',origine:'',tacheId:'',deposePar:'',type:'',size:'',sujetId:'',tri:'RECENT',page:0});
  const setDocPeriod=(period)=>{const now=new Date(),asDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;let from=null,to=asDate(now);if(period==='TODAY')from=to;else if(period==='7'||period==='30'){const d=new Date(now);d.setDate(d.getDate()-Number(period));from=asDate(d)}else if(period==='MONTH'){const d=new Date(now.getFullYear(),now.getMonth(),1);from=asDate(d)}else if(period==='YEAR'){from=`${now.getFullYear()}-01-01`}setDocumentFilters(p=>({...p,du:from||'',au:to,page:0}))};
  const openDocumentPreview=async(doc)=>{if(!isDocumentPreviewable(doc))return;try{const response=doc.resourceType==='DEMANDE'?await api.get(`/demandes/${doc.demandeId}/pieces-jointes/${doc.pieceJointeId}/telechargement`,{responseType:'blob'}):await api.get(`/documents/${doc.id}/download`,{responseType:'blob'});const preview=await createDocumentPreview(response.data,doc);setDocumentPreview({...preview,name:doc.nom})}catch{notify('Aperçu indisponible pour ce fichier.')}};
  const closeDocumentPreview=()=>{if(documentPreview?.url)URL.revokeObjectURL(documentPreview.url);setDocumentPreview(null)};

  const profileErrors = {
    prenom: profileData.prenom.trim().length < 2 || profileData.prenom.trim().length > 50 ? 'Le prénom doit contenir entre 2 et 50 caractères.' : '',
    nom: profileData.nom.trim().length < 2 || profileData.nom.trim().length > 50 ? 'Le nom doit contenir entre 2 et 50 caractères.' : '',
    telephone: profileData.telephone.trim() && !/^\+[1-9]\d{7,14}$/.test(profileData.telephone.trim()) ? 'Saisissez un numéro international, par exemple +33123456789.' : '',
  };
  const profileHasChanges = ['prenom', 'nom', 'telephone'].some((key) => profileData[key].trim() !== String(profileInfo[key] || '').trim());
  const profileValid = Object.values(profileErrors).every((error) => !error);
  const passwordCriteria = {
    length: passwordData.nouveauMotDePasse.length >= 8,
    uppercase: /[A-Z]/.test(passwordData.nouveauMotDePasse),
    lowercase: /[a-z]/.test(passwordData.nouveauMotDePasse),
    number: /\d/.test(passwordData.nouveauMotDePasse),
    different: Boolean(passwordData.motDePasseActuel) && passwordData.nouveauMotDePasse !== passwordData.motDePasseActuel,
  };
  const passwordStrength = Object.values(passwordCriteria).filter(Boolean).length;
  const passwordValid = Object.values(passwordCriteria).every(Boolean)
    && passwordData.confirmation.length > 0 && passwordData.confirmation === passwordData.nouveauMotDePasse;
  const notificationPreferencesChanged = NOTIFICATION_PREFERENCE_ITEMS.some(([key]) =>
    Boolean(notificationPreferences[key]) !== Boolean(profileInfo.preferencesNotifications?.[key] ?? DEFAULT_NOTIFICATION_PREFERENCES[key]));
  const managerContact = projects.find((project) => project.managerNom || project.managerEmail);
  const profileFullName = `${profileData.prenom || profileInfo.prenom || ''} ${profileData.nom || profileInfo.nom || ''}`.trim() || 'Client';
  const profileInitials = profileFullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileValid || !profileHasChanges) return;
    try {
      setSavingProfile(true);
      const res = await api.patch('/auth/me', {
        prenom: profileData.prenom.trim(),
        nom: profileData.nom.trim(),
        telephone: profileData.telephone.trim(),
      });
      setProfileInfo((current) => ({ ...current, ...res.data }));
      setProfileData({ prenom: res.data.prenom || '', nom: res.data.nom || '', telephone: res.data.telephone || '' });
      if (onUserUpdated) onUserUpdated({ ...user, ...res.data });
      notify('Profil mis à jour.', 'success');
    } catch (err) {
      notify(err.response?.data?.error || 'Impossible de mettre à jour le profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const nextErrors = {
      current: passwordData.motDePasseActuel ? '' : 'Saisissez votre mot de passe actuel.',
      next: Object.values(passwordCriteria).every(Boolean) ? '' : 'Le nouveau mot de passe ne respecte pas tous les critères.',
      confirm: passwordData.confirmation === passwordData.nouveauMotDePasse ? '' : 'La confirmation doit être identique au nouveau mot de passe.',
    };
    setPasswordFieldError(nextErrors);
    if (Object.values(nextErrors).some(Boolean) || !passwordValid) return;
    try {
      setSavingPassword(true);
      const response = await api.post('/auth/me/password', {
        motDePasseActuel: passwordData.motDePasseActuel,
        nouveauMotDePasse: passwordData.nouveauMotDePasse,
      });
      if (response.data?.token) localStorage.setItem('token', response.data.token);
      setPasswordData({ motDePasseActuel: '', nouveauMotDePasse: '', confirmation: '' });
      setPasswordFieldError({ current: '', next: '', confirm: '' });
      await loadClientProfile();
      notify('Mot de passe mis à jour.', 'success');
    } catch (err) {
      const message = err.response?.data?.error || 'Impossible de changer le mot de passe.';
      setPasswordFieldError((current) => ({ ...current, current: message.toLowerCase().includes('actuel') ? message : current.current, next: message.toLowerCase().includes('mot de passe') && !message.toLowerCase().includes('actuel') ? message : current.next }));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveNotificationPreferences = async (event) => {
    event.preventDefault();
    try {
      setSavingPreferences(true);
      const response = await api.patch('/auth/me', { preferencesNotifications: notificationPreferences });
      setProfileInfo((current) => ({ ...current, ...response.data }));
      setNotificationPreferences({ ...DEFAULT_NOTIFICATION_PREFERENCES, ...(response.data?.preferencesNotifications || notificationPreferences) });
      notify('Préférences enregistrées.', 'success');
    } catch (error) {
      notify(error.response?.data?.error || 'Impossible d’enregistrer les préférences.');
    } finally {
      setSavingPreferences(false);
    }
  };

  const openNotification = (n) => {
    setNotifOpen(false);
    if (!n.lu) {
      api.patch(`/notifications/${encodeURIComponent(n.id)}/lu`)
        .then(() => setNotifications((current) => current.map((item) =>
          item.id === n.id ? { ...item, lu: true } : item
        )))
        .catch((err) => console.error('Erreur lors du marquage de la notification:', err));
    }

    if (n.type === 'DEMANDE') {
      setActiveTab('demandes');
      return;
    }
    if (n.type === 'REUNION') {
      setActiveTab('reunions');
      return;
    }
    if (n.type === 'ETAPE' && n.projetId) {
      const found = projects.find((p) => p.id === n.projetId);
      if (found) openProject(found);
      else setActiveTab('projets');
      return;
    }
    if (n.type === 'TACHE' && n.projetId) {
      const found = projects.find((p) => String(p.id) === String(n.projetId));
      if (found) openProject(found, 'taches');
      else setActiveTab('projets');
    }
  };

  // ── Filtered projects ───────────────────────────────────────────
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchSearch =
        search === '' ||
        p.nom?.toLowerCase().includes(search.toLowerCase()) ||
        p.code?.toLowerCase().includes(search.toLowerCase()) ||
        p.clientNom?.toLowerCase().includes(search.toLowerCase()) ||
        p.managerNom?.toLowerCase().includes(search.toLowerCase());

      const normStatut = (p.statut || '').toUpperCase();
      let matchStatus = true;
      if (statusFilter === 'Actif' || statusFilter === 'En cours') matchStatus = normStatut === 'ACTIF' || normStatut === 'EN_COURS';
      if (statusFilter === 'En pause') matchStatus = normStatut === 'EN_PAUSE';
      if (statusFilter === 'Archivé' || statusFilter === 'Clôturé') matchStatus = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(normStatut);

      return matchSearch && matchStatus;
    });
  }, [projects, search, statusFilter]);

  // ── « Mes demandes » : filtrage par type et par statut ──────────
  const filteredDemandes = useMemo(() => {
    return demandes.filter((d) => {
      const type = d.type || 'NOUVEAU_PROJET';
      const typeOk = demandeTypeFilter === 'TOUS' || type === demandeTypeFilter;
      const statut = (d.statut || 'EN_ATTENTE').toUpperCase();
      const statutOk = demandeStatusFilter === 'TOUS' || statut === demandeStatusFilter;
      return typeOk && statutOk;
    });
  }, [demandes, demandeTypeFilter, demandeStatusFilter]);

  // ── KPI: steps waiting for client validation ────────────────────
  const stepsToValidate = useMemo(() => {
    let count = 0;
    projects.forEach((p) => {
      (p.volets || []).forEach((v) => {
        if (v.type === 'CLIENT') {
          (v.etapes || []).forEach((e) => {
            const st = (e.statut || '').toUpperCase();
            if (st === 'VALIDEE' || st === 'REFUSEE') return;
            const r = (e.roleAutorise || '').toUpperCase();
            const val = (e.validateur || '').toUpperCase();
            if (r.includes('DOUBLE') || val.includes('DOUBLE')) {
              if (!e.valideParTiers) count++;
            } else if (r === 'CLIENT' || val.includes('CLIENT')) {
              count++;
            }
          });
        }
      });
    });
    return count;
  }, [projects]);

  // ── Export to CSV ───────────────────────────────────────────────
  const handleExportCSV = () => {
    const headers = ['Code', 'Nom', 'Client', 'Manager', 'Statut', 'Avancement', 'Echéance'];
    const rows = filteredProjects.map((p) => [
      p.code || '',
      `"${p.nom || ''}"`,
      `"${p.clientNom || ''}"`,
      `"${p.managerNom || ''}"`,
      p.statut || '',
      `${p.avancement || 0}%`,
      p.dateEcheance || '',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `CBE_Mes_Projets_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const calendarDays = useMemo(() => buildCalendarDays(calYear, calMonth), [calYear, calMonth]);
  const calMonthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const meetingDays = useMemo(() => {
    const set = new Set();
    reunions.forEach((meeting) => {
      const date = parseMeetingDate(meeting.dateDebut, meeting.timeZone);
      if (date && date.getFullYear() === calYear && date.getMonth() === calMonth) set.add(Number(date.toLocaleDateString('fr-FR', { day: 'numeric', timeZone: meeting.timeZone })));
    });
    return set;
  }, [reunions, calYear, calMonth]);

  // ── User display ────────────────────────────────────────────────
  const clientFullName = user
    ? `${user.prenom || ''} ${user.nom || ''}`.trim() || user.email || 'Client'
    : 'Client';
  const clientInitials = useMemo(() => {
    if (!user) return 'C';
    const p = user.prenom?.[0] || '';
    const n = user.nom?.[0] || '';
    return (p + n).toUpperCase() || user.email?.[0]?.toUpperCase() || 'C';
  }, [user]);

  // ── Status badge helpers ────────────────────────────────────────
  function getStatusBadge(statut) {
    const norm = (statut || '').toUpperCase();
    if (norm === 'EN_PAUSE') return { cls: 'avalider', label: '• En pause' };
    if (norm === 'ARCHIVE' || norm === 'CLOTURE' || norm === 'TERMINE') return { cls: 'cloture', label: '• Archivé' };
    return { cls: 'encours', label: '• Actif' };
  }

  const INITIAL_COLORS = {
    A: { bg: '#fef2f2', color: '#dc2626' },
    B: { bg: '#eff6ff', color: '#0284c7' },
    C: { bg: '#ecfdf5', color: '#059669' },
    D: { bg: '#f5f3ff', color: '#7c3aed' },
    E: { bg: '#fffbeb', color: '#d97706' },
    F: { bg: '#f0fdf4', color: '#16a34a' },
    G: { bg: '#fdf4ff', color: '#a21caf' },
    H: { bg: '#fff7ed', color: '#ea580c' },
    I: { bg: '#eff6ff', color: '#0284c7' },
    J: { bg: '#fef9c3', color: '#a16207' },
    K: { bg: '#ecfdf5', color: '#059669' },
    L: { bg: '#fef2f2', color: '#dc2626' },
    M: { bg: '#eff6ff', color: '#0284c7' },
    N: { bg: '#f5f3ff', color: '#7c3aed' },
    O: { bg: '#fff7ed', color: '#ea580c' },
    P: { bg: '#ecfdf5', color: '#059669' },
    Q: { bg: '#fffbeb', color: '#d97706' },
    R: { bg: '#f7fee7', color: '#65a30d' },
    S: { bg: '#fdf4ff', color: '#a21caf' },
    T: { bg: '#eff6ff', color: '#0284c7' },
    U: { bg: '#f0fdf4', color: '#16a34a' },
    V: { bg: '#fff7ed', color: '#ea580c' },
    W: { bg: '#fef9c3', color: '#a16207' },
    X: { bg: '#fef2f2', color: '#dc2626' },
    Y: { bg: '#f5f3ff', color: '#7c3aed' },
    Z: { bg: '#ecfdf5', color: '#059669' },
  };

  function avatarColor(name) {
    const c = (name?.[0] || 'P').toUpperCase();
    return INITIAL_COLORS[c] || { bg: '#eff6ff', color: '#0284c7' };
  }

  // Libellé neutre : aucune terminologie métier visible côté client.
  function demandeTypeLabel(type) {
    return type === 'EVOLUTION' ? "Demande d'évolution" : 'Demande de projet';
  }

  function getDemandeStatus(statut) {
    const s = (statut || '').toUpperCase();
    if (s === 'CONVERTIE' || s === 'CONVERTIE_EN_PROJET') return { cls: 'acceptee', label: 'Convertie en projet' };
    if (s === 'ACCEPTEE') return { cls: 'acceptee', label: 'Acceptée' };
    if (s === 'REFUSEE') return { cls: 'refusee', label: 'Refusée' };
    if (s === 'REUNION_PLANIFIEE' || s === 'REUNION_FIXEE') return { cls: 'attente', label: 'Réunion planifiée' };
    return { cls: 'attente', label: 'En attente' };
  }

  // Ouvre le détail d'un projet sur un onglet donné (avancement par défaut)
  const openProject = (project, tab = 'avancement') => {
    setSelectedProjectTab(tab);
    setSelectedProject(project);
  };

  return (
    <div className="client-space-layout">
      <NetworkBanner />
      {/* ── Left Sidebar ─────────────────────────────────────── */}
      <ClientSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onLogout={onLogout}
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* ── Main Content ─────────────────────────────────────── */}
      <div className="client-space-main">
        {/* ── Topbar ────────────────────────────────────────── */}
        <header className="client-topbar">
          <div className="client-topbar-left">
            <button
              type="button"
              className="client-topbar-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Ouvrir le menu"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="client-topbar-breadcrumb">
              {selectedProject ? (
                <>
                  <button
                    type="button"
                    className="client-crumb-link"
                    onClick={() => {
                      setSelectedProject(null);
                      fetchClientProjects();
                    }}
                  >
                    Mes Projets
                  </button>
                  <span className="client-crumb-sep">&gt;</span>
                  <span className="client-crumb-current">{selectedProject.nom}</span>
                </>
              ) : (
                <>
                  <span className="client-crumb-root">Espace Client</span>
                  <span className="client-crumb-sep">&gt;</span>
                  <span className="client-crumb-current">
                    {activeTab === 'projets' && 'Projets'}
                    {activeTab === 'reunions' && 'Réunions'}
                    {activeTab === 'demandes' && 'Mes demandes'}
                    {activeTab === 'documents' && 'Documents'}
                    {activeTab === 'overview' && "Vue d'ensemble"}
                    {(activeTab === 'profil' || activeTab === 'settings') && 'Profil'}
                    {activeTab === 'ajout' && "Nouvelle demande"}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="client-topbar-actions">
            <div className="client-search-box">
              <Icon name="search" size={15} />
              <input
                type="text"
                placeholder="Rechercher dans CBE..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <span className="client-search-badge">⌘ K</span>
            </div>

            <div className="client-notif-wrap" ref={notifRef}>
              <button
                type="button"
                className="client-btn-notification"
                title="Notifications"
                onClick={() => setNotifOpen((prev) => !prev)}
              >
                <Icon name="bell" size={18} />
                {notifications.some((notification) => !notification.lu) && <span className="client-notif-dot" />}
              </button>
              {notifOpen && (
                <div className="client-notif-panel">
                  <div className="client-notif-panel-head">Notifications</div>
                  {notifications.length === 0 ? (
                    <p className="client-notif-empty">Aucune notification pour le moment.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className={`client-notif-item ${n.lu ? 'read' : 'unread'}`}
                        onClick={() => openNotification(n)}
                      >
                        <strong>{n.titre}</strong>
                        <span>{n.message}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="client-profile-dropdown-wrapper" ref={userMenuRef}>
              <button
                type="button"
                className="client-profile-trigger"
                onClick={() => setUserMenuOpen((prev) => !prev)}
              >
                <div className="client-user-avatar-circle">{clientInitials}</div>
                <div className="client-user-info-text">
                  <span className="client-user-fullname">{clientFullName}</span>
                  <span className="client-user-subrole">Client</span>
                </div>
                <Icon name="chevron" size={14} />
              </button>

              {userMenuOpen && (
                <div className="client-user-menu">
                  <button
                    type="button"
                    className="client-menu-item"
                    onClick={() => { setActiveTab('profil'); setUserMenuOpen(false); }}
                  >
                    <Icon name="user" size={15} />
                    <span>Mon profil</span>
                  </button>
                  <button
                    type="button"
                    className="client-menu-item"
                    onClick={() => { setActiveTab('projets'); setUserMenuOpen(false); }}
                  >
                    <Icon name="folder" size={15} />
                    <span>Mes projets</span>
                  </button>
                  <hr style={{ margin: '4px 0', border: 'none', borderTop: '1px solid #f1f5f9' }} />
                  <button type="button" className="client-menu-item logout" onClick={onLogout}>
                    <Icon name="logout" size={15} />
                    <span>Se déconnecter</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ── Content ───────────────────────────────────────── */}
        <main className="client-content-view">
          {selectedProject ? (
            <ClientProjectDetail
              project={selectedProject}
              currentUser={user}
              initialTab={selectedProjectTab}
              onBack={() => {
                setSelectedProject(null);
                fetchClientProjects();
              }}
              onProjectUpdated={handleProjectUpdated}
              onEvolutionCreated={fetchClientDemandes}
            />
          ) : (
            <>

              {/* ====================================================
              TAB: PROJETS
              ==================================================== */}
              {activeTab === 'projets' && (
                <>
                  <div className="client-category-tag">PORTEFEUILLE</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Mes Projets</h1>
                      <p className="client-page-subtitle">
                        Suivez l'avancement de vos projets et validez les étapes qui vous sont soumises.
                      </p>
                    </div>
                    <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('projets')}>
                      <Icon name="plus" size={16} />
                      <span>Demander un projet</span>
                    </button>
                  </div>

                  {/* Filter bar */}
                  <div className="client-filter-bar">
                    <div className="client-filter-left">
                      <div className="client-filter-search-input">
                        <Icon name="search" size={15} />
                        <input
                          type="text"
                          placeholder="Rechercher..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="client-filter-right" ref={filterRef}>
                      <button
                        type="button"
                        className="client-btn-filter"
                        onClick={() => setShowFilterMenu((prev) => !prev)}
                      >
                        <Icon name="filter" size={15} />
                        <span>Filtres {statusFilter !== 'Tous' && `(${statusFilter})`}</span>
                      </button>

                      {showFilterMenu && (
                        <div className="client-filter-dropdown-menu">
                          {['Tous', 'Actif', 'En pause', 'Archivé'].map((status) => (
                            <button
                              key={status}
                              type="button"
                              className={`client-filter-option ${statusFilter === status ? 'active' : ''}`}
                              onClick={() => { setStatusFilter(status); setShowFilterMenu(false); }}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      )}

                      <button type="button" className="client-btn-filter" onClick={handleExportCSV} title="Exporter CSV">
                        <Icon name="download" size={15} />
                        <span>Exporter</span>
                      </button>

                      <div className="client-view-toggle">
                        <button
                          type="button"
                          className={`client-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                          onClick={() => setViewMode('grid')}
                          title="Vue grille"
                        >
                          <Icon name="grid" size={15} />
                        </button>
                        <button
                          type="button"
                          className={`client-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                          onClick={() => setViewMode('list')}
                          title="Vue liste"
                        >
                          <Icon name="menu" size={15} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Projects grid / empty state */}
                  {loading ? (
                    <div className="client-loading-state">
                      <div className="client-loading-spinner" />
                      <span>Chargement de vos projets...</span>
                    </div>
                  ) : filteredProjects.length > 0 ? (
                    <div className={viewMode === 'list' ? 'client-projects-list' : 'client-projects-cards-grid'}>
                      {filteredProjects.map((p) => {
                        const initial = (p.nom?.[0] || 'P').toUpperCase();
                        const { cls: statusClass, label: statusLabel } = getStatusBadge(p.statut);
                        const av = avatarColor(p.nom);

                        return (
                          <div
                            key={p.id}
                            className="client-project-figma-card"
                            onClick={() => openProject(p)}
                          >
                            <div className="client-prj-card-top">
                              <div className="client-prj-card-initial" style={{ backgroundColor: av.bg, color: av.color }}>
                                {initial}
                              </div>
                              <span className={`client-prj-status-badge ${statusClass}`}>{statusLabel}</span>
                            </div>

                            <div className="client-prj-card-code">{p.code || `PRJ - 00${p.id}`}</div>
                            <h3 className="client-prj-card-title">{p.nom}</h3>
                            <div className="client-prj-card-company">
                              <Icon name="building" size={14} />
                              <span>{p.clientNom || user?.raisonSociale || '—'}</span>
                            </div>

                            <div className="client-prj-card-meta-row">
                              <div className="client-prj-meta-col">
                                <span>Manager</span>
                                <span>{p.managerNom || '—'}</span>
                              </div>
                              <div className="client-prj-meta-col">
                                <span>Échéance</span>
                                <span>{p.dateEcheance || '—'}</span>
                              </div>
                            </div>

                            <div className="client-prj-card-progress">
                              <div className="client-prj-card-progress-head">
                                <span>Avancement global</span>
                                <strong>{p.avancement || 0}%</strong>
                              </div>
                              <div className="client-progress-track">
                                <div
                                  className="client-progress-fill"
                                  style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                                />
                              </div>
                            </div>

                            <div className="client-prj-card-footer">
                              <div className="client-prj-footer-left">
                                <div className="client-prj-footer-item">
                                  <Icon name="folder" size={14} />
                                  <span>Accéder au projet</span>
                                </div>
                              </div>
                              <span className="client-prj-footer-arrow">
                                <Icon name="arrow" size={14} />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : search !== '' || statusFilter !== 'Tous' ? (
                    <div className="client-empty-state">
                      <div className="client-empty-icon">
                        <Icon name="search" size={36} />
                      </div>
                      <h4>Aucun résultat</h4>
                      <p>Aucun projet ne correspond à vos critères de recherche.</p>
                      <button
                        type="button"
                        className="client-btn-filter"
                        onClick={() => { setSearch(''); setStatusFilter('Tous'); }}
                      >
                        Réinitialiser les filtres
                      </button>
                    </div>
                  ) : (
                    <div className="client-empty-state">
                      <div className="client-empty-icon">
                        <Icon name="folder" size={36} />
                      </div>
                      <h4>Aucun projet actif</h4>
                      <p>
                        Votre manager CBE créera votre espace projet dès le démarrage de votre mission.<br />
                        Vous pouvez également soumettre une demande d'accompagnement.
                      </p>
                      <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('projets')}>
                        <Icon name="plus" size={15} />
                        <span>Soumettre une demande</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* ====================================================
              TAB: RÉUNIONS
              ==================================================== */}
              {activeTab === 'reunions' && (
                <>
                  <div className="client-category-tag">CALENDRIER</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Mes réunions</h1>
                      <p className="client-page-subtitle">
                        Consultez vos réunions d'échange, répondez aux invitations et accédez aux comptes rendus.
                      </p>
                    </div>
                    <button type="button" className="client-btn-primary" onClick={() => {
                      setNewMeetingData({ projetId: '', titre: '', description: '', dateDebut: '', dateFin: '', type: 'EN_LIGNE', lienVisio: '', lieuNom: '', lieuAdresse: '', lieuVille: '', lieuComplement: '', rappelMinutes: 60 });
                      setIsMeetingModalOpen(true);
                    }} disabled={projects.length === 0}>
                      <Icon name="plus" size={15} />
                      <span>Proposer une réunion</span>
                    </button>
                  </div>

                  {/* Onglets : À venir / Passées */}
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                    <button
                      type="button"
                      className={`client-btn-filter ${meetingTab === 'upcoming' ? 'active' : ''}`}
                      onClick={() => setMeetingTab('upcoming')}
                      style={meetingTab === 'upcoming' ? { background: '#0284c7', color: '#ffffff', borderColor: '#0284c7', fontWeight: 600 } : {}}
                    >
                      À venir ({reunions.filter((r) => {
                        return !isMeetingClosedOrEnded(r);
                      }).length})
                    </button>
                    <button
                      type="button"
                      className={`client-btn-filter ${meetingTab === 'past' ? 'active' : ''}`}
                      onClick={() => setMeetingTab('past')}
                      style={meetingTab === 'past' ? { background: '#0284c7', color: '#ffffff', borderColor: '#0284c7', fontWeight: 600 } : {}}
                    >
                      Passées ({reunions.filter((r) => {
                        return isMeetingClosedOrEnded(r);
                      }).length})
                    </button>
                  </div>

                  {/* Meetings list + mini calendar */}
                  <div className="client-reunions-two-cols">
                    {/* Left: Meetings list */}
                    <div className="client-upcoming-box">
                      <div className="client-upcoming-title">
                        {meetingTab === 'upcoming' ? 'Réunions à venir' : 'Réunions passées & Comptes rendus'}
                      </div>

                      {reunionsLoading ? (
                        <div className="client-loading-state">
                          <div className="client-loading-spinner" />
                          <span>Chargement des réunions...</span>
                        </div>
                      ) : (() => {
                        const now = new Date();
                        const displayed = reunions.filter((r) => {
                          const isClosedOrEnded = isMeetingClosedOrEnded(r, now);
                          if (meetingTab === 'upcoming') {
                            return !isClosedOrEnded;
                          } else {
                            return isClosedOrEnded;
                          }
                        });

                        if (displayed.length === 0) {
                          return (
                            <div className="client-empty-state" style={{ padding: '40px 20px' }}>
                              <div className="client-empty-icon">
                                <Icon name="calendar" size={32} />
                              </div>
                              <h4>{meetingTab === 'upcoming' ? 'Aucune réunion à venir' : 'Aucune réunion passée'}</h4>
                              <p>
                                {meetingTab === 'upcoming'
                                  ? 'Vous n\'avez aucune réunion programmée pour le moment.'
                                  : 'Aucune réunion clôturée dans l\'historique.'}
                              </p>
                            </div>
                          );
                        }

                        return (
                          <div className="client-meetings-list">
                            {displayed.map((reu) => {
                              const isPresential = reu.type === 'PRESENTIEL' || reu.type === 'PRESENTIELLE';
                              const isPlanifiee = reu.statut === 'PLANIFIEE';

                              return (
                                <div key={reu.id} className="client-meeting-item-card" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                                    <div className="client-meeting-left">
                                      <div className="client-meeting-date-box">
                                        <span className="client-meeting-day-num">{reu.day}</span>
                                        <span className="client-meeting-month-name">{reu.month}</span>
                                      </div>
                                      <div className="client-meeting-details">
                                        <span className="client-meeting-time">{reu.time}</span>
                                        <h4 className="client-meeting-titre">{reu.titre}</h4>
                                        <span className="client-meeting-sub">{reu.subtitle}</span>
                                        <div className="client-meeting-attendee-tag">
                                          <span>Avec</span>
                                          <div className="client-attendee-circle">{reu.participantInit}</div>
                                          <strong>{reu.participantNom}</strong>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="client-meeting-right" style={{ alignItems: 'flex-end' }}>
                                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                        <span style={{
                                          fontSize: '11px',
                                          fontWeight: 600,
                                          padding: '2px 8px',
                                          borderRadius: '12px',
                                          background: isPresential ? '#e0e7ff' : '#e0f2fe',
                                          color: isPresential ? '#3730a3' : '#0369a1'
                                        }}>
                                          {isPresential ? 'Présentiel' : 'En ligne'}
                                        </span>
                                        <span className={`client-meeting-status-pill ${reu.statut === 'ANNULEE' ? 'refusee' : reu.statut === 'CLOTUREE' ? 'confirmee' : 'enattente'}`}>
                                          {reu.statut === 'ANNULEE' ? 'Annulée' : reu.statut === 'CLOTUREE' ? 'Clôturée' : 'Planifiée'}
                                        </span>
                                      </div>

                                      {reu.statut === 'ANNULEE' && reu.motifAnnulation && (
                                        <div className="meeting-cancellation-note">
                                          <strong>Motif d’annulation :</strong> {reu.motifAnnulation}
                                        </div>
                                      )}

                                      {/* Réponse du client si planifiée */}
                                      {isPlanifiee && (
                                        <span className={`client-meeting-status-pill ${reu.maReponse === 'ACCEPTE' ? 'confirmee' : reu.maReponse === 'REFUSE' ? 'refusee' : 'enattente'}`} style={{ marginTop: '6px' }}>
                                          {reu.maReponse === 'ACCEPTE'
                                            ? 'Acceptée'
                                            : reu.maReponse === 'REFUSE'
                                              ? 'Déclinée'
                                              : 'En attente'}
                                        </span>
                                      )}

                                      {/* Répondre à l'invitation */}
                                      {isPlanifiee && (
                                        <div style={{ marginTop: '8px' }}>
                                          {reu.maReponse === 'REFUSE' && (
                                            <p className="meeting-refusal-note"><strong>Votre motif :</strong> {reu.motifRefus || 'Motif non renseigné.'}</p>
                                          )}
                                          <MeetingResponseActions meetingId={reu.id} response={reu.maReponse || 'EN_ATTENTE'} onRespond={handleRespondMeeting} />
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Détails complémentaires : Lieu ou Lien visio */}
                                  <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid #f1f5f9', fontSize: '12.5px' }}>
                                    {!isPresential && reu.lienVisio && reu.statut !== 'ANNULEE' && (
                                      <MeetingJoinLink
                                        meeting={reu}
                                        className="client-btn-filter"
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px', fontSize: '12px', textDecoration: 'none' }}
                                      >
                                        <Icon name="external" size={13} />
                                        <span>Rejoindre la visio : {reu.lienVisio}</span>
                                      </MeetingJoinLink>
                                    )}
                                    {isPresential && (
                                      <div style={{ color: '#334155' }}>
                                        <strong>Lieu :</strong> {reu.lieuNom ? `${reu.lieuNom} – ${reu.lieuAdresse}, ${reu.lieuVille}` : 'Lieu précisé lors de la convocation'}
                                        {reu.lieuComplement && ` (${reu.lieuComplement})`}
                                      </div>
                                    )}
                                  </div>

                                  {/* Ordre du jour ou description */}
                                  {reu.description && (
                                    <div style={{ marginTop: '6px', fontSize: '12px', color: '#475569', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px' }}>
                                      {reu.description}
                                    </div>
                                  )}

                                  {/* Compte-rendu de réunion */}
                                  {reu.compteRendu && (
                                    <div className="client-cr-box" style={{ marginTop: '10px' }}>
                                      <div className="client-cr-title">
                                        <Icon name="file" size={13} />
                                        <span>Compte rendu de réunion :</span>
                                      </div>
                                      <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#1e293b', whiteSpace: 'pre-wrap' }}>
                                        {reu.compteRendu}
                                      </p>
                                    </div>
                                  )}
                                  {!reu.compteRendu && meetingTab === 'past' && (
                                    <div style={{ marginTop: '8px', fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                                      Aucun compte rendu rédigé pour cette réunion.
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Right: Dynamic mini calendar */}
                    <div className="client-mini-calendar-card">
                      <div className="client-mini-cal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <button
                          type="button"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '16px', padding: '0 4px' }}
                          onClick={() => {
                            const d = new Date(calYear, calMonth - 1, 1);
                            setCalYear(d.getFullYear());
                            setCalMonth(d.getMonth());
                          }}
                        >
                          ‹
                        </button>
                        <span style={{ fontWeight: 700, fontSize: '13px', textTransform: 'capitalize' }}>
                          {calMonthLabel}
                        </span>
                        <button
                          type="button"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '16px', padding: '0 4px' }}
                          onClick={() => {
                            const d = new Date(calYear, calMonth + 1, 1);
                            setCalYear(d.getFullYear());
                            setCalMonth(d.getMonth());
                          }}
                        >
                          ›
                        </button>
                      </div>

                      <div className="client-mini-cal-weekdays">
                        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                          <span key={i}>{d}</span>
                        ))}
                      </div>

                      <div className="client-mini-cal-grid">
                        {calendarDays.map((cell, i) => {
                          const isToday =
                            !cell.otherMonth &&
                            cell.day === today.getDate() &&
                            calYear === today.getFullYear() &&
                            calMonth === today.getMonth();
                          const hasMeeting = !cell.otherMonth && meetingDays.has(cell.day);
                          return (
                            <div
                              key={i}
                              className={`client-mini-cal-cell${cell.otherMonth ? ' other-month' : ''}${isToday ? ' active' : ''}`}
                              style={hasMeeting && !isToday ? { fontWeight: 700, color: '#0284c7', position: 'relative' } : {}}
                              title={hasMeeting ? 'Réunion ce jour' : undefined}
                            >
                              {cell.day}
                              {hasMeeting && !cell.otherMonth && (
                                <span style={{
                                  position: 'absolute', bottom: '2px', left: '50%',
                                  transform: 'translateX(-50%)',
                                  width: '4px', height: '4px', borderRadius: '50%',
                                  background: '#0284c7', display: 'block'
                                }} />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="client-mini-cal-legend">
                        <div className="client-cal-legend-item">
                          <span className="client-legend-dot blue" />
                          <span>Réunion planifiée</span>
                        </div>
                        <div className="client-cal-legend-item">
                          <span className="client-legend-dot cyan" />
                          <span>Aujourd'hui</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
                            {/* ====================================================
              TAB: DEMANDES
              ==================================================== */}
              {activeTab === 'demandes' && (
                <>
                  <div className="client-category-tag">SUIVI</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Mes demandes</h1>
                      <p className="client-page-subtitle">
                        Suivez les demandes d'accompagnement transmises à votre équipe CBE.
                      </p>
                    </div>
                    <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('demandes')}>
                      <Icon name="plus" size={16} />
                      <span>Nouvelle demande</span>
                    </button>
                  </div>

                  {demandesLoading ? (
                    <div className="client-loading-state">
                      <div className="client-loading-spinner" />
                      <span>Chargement de vos demandes...</span>
                    </div>
                  ) : demandes.length === 0 ? (
                    <div className="client-empty-state">
                      <div className="client-empty-icon">
                        <Icon name="send" size={36} />
                      </div>
                      <h4>Aucune demande</h4>
                      <p>Soumettez une demande d'accompagnement pour qu'elle apparaisse ici et dans l'espace admin CBE.</p>
                      <button type="button" className="client-btn-primary" onClick={() => openNewProjectRequest('demandes')}>
                        <Icon name="plus" size={15} />
                        <span>Soumettre une demande</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Filtres par type et par statut */}
                      <div className="client-demandes-filters">
                        <select
                          className="client-form-select"
                          value={demandeTypeFilter}
                          onChange={(e) => setDemandeTypeFilter(e.target.value)}
                          aria-label="Filtrer par type"
                        >
                          <option value="TOUS">Tous les types</option>
                          <option value="NOUVEAU_PROJET">Demande de projet</option>
                          <option value="EVOLUTION">Demande d'évolution</option>
                        </select>
                        <select
                          className="client-form-select"
                          value={demandeStatusFilter}
                          onChange={(e) => setDemandeStatusFilter(e.target.value)}
                          aria-label="Filtrer par statut"
                        >
                          <option value="TOUS">Tous les statuts</option>
                          <option value="EN_ATTENTE">En attente</option>
                          <option value="ACCEPTEE">Acceptée</option>
                          <option value="REUNION_PLANIFIEE">Réunion planifiée</option>
                          <option value="REFUSEE">Refusée</option>
                          <option value="CONVERTIE_EN_PROJET">Convertie en projet</option>
                        </select>
                      </div>

                      {filteredDemandes.length === 0 ? (
                        <div className="client-empty-state">
                          <div className="client-empty-icon">
                            <Icon name="filter" size={36} />
                          </div>
                          <h4>Aucun résultat</h4>
                          <p>Aucune demande ne correspond à ces filtres.</p>
                          <button
                            type="button"
                            className="client-btn-filter"
                            onClick={() => { setDemandeTypeFilter('TOUS'); setDemandeStatusFilter('TOUS'); }}
                          >
                            Réinitialiser les filtres
                          </button>
                        </div>
                      ) : (
                        <div className="client-demandes-list">
                          {filteredDemandes.map((d) => {
                            const st = getDemandeStatus(d.statut);
                            const statut = (d.statut || '').toUpperCase();
                            const isConvertie = statut === 'CONVERTIE' || statut === 'CONVERTIE_EN_PROJET';
                            const expanded = expandedDemandeId === d.id;
                            return (
                              <div key={d.id} className="client-demande-card">
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <span className="client-demande-type">{demandeTypeLabel(d.type)}</span>
                                  <h3>{d.titre}</h3>

                                  {expanded && (
                                    <>
                                      {d.description && <p className="client-demande-desc">{d.description}</p>}
                                      <span className="client-demande-meta">
                                        {d.createdAt ? `Envoyée le ${new Date(d.createdAt).toLocaleDateString('fr-FR')}` : ''}
                                        {d.echeanceSouhaitee ? ` · Échéance souhaitée ${d.echeanceSouhaitee}` : ''}
                                      </span>
                                      {statut === 'REFUSEE' && d.commentaire && (
                                        <p className="client-demande-desc"><strong>Motif du refus :</strong> {d.commentaire}</p>
                                      )}
                                      {d.reunionTitre && (
                                        <p className="client-demande-desc">
                                          <strong>Réunion :</strong> {d.reunionTitre}
                                          {d.reunionDateDebut ? ` · ${new Date(d.reunionDateDebut).toLocaleString('fr-FR')}` : ''}
                                        </p>
                                      )}
                                      {isConvertie && d.projetCreeNom && (
                                        <p className="client-demande-desc">
                                          <strong>Projet créé :</strong> {d.projetCreeCode ? `[${d.projetCreeCode}] ` : ''}{d.projetCreeNom}
                                        </p>
                                      )}
                                    </>
                                  )}
                                </div>

                                <div className="client-demande-side">
                                  <span className={`client-demande-status ${st.cls}`}>{st.label}</span>
                                  <button
                                    type="button"
                                    className="client-btn-filter"
                                    onClick={() => setExpandedDemandeId(expanded ? null : d.id)}
                                  >
                                    {expanded ? 'Masquer' : 'Détail'}
                                  </button>
                                  {isConvertie && d.projetCreeId && (
                                    <button
                                      type="button"
                                      className="client-btn-filter"
                                      onClick={() => openProject({
                                        id: d.projetCreeId,
                                        nom: d.projetCreeNom,
                                        code: d.projetCreeCode,
                                      })}
                                    >
                                      Voir le projet
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {/* ====================================================
              TAB: DEMANDE D'AJOUT (Remplace Tâches)
              ==================================================== */}
              {activeTab === 'ajout' && (
                <>
                  <div className="client-category-tag">COLLABORATION</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Nouvelle demande</h1>
                      <p className="client-page-subtitle">
                        Décrivez le nouveau projet que vous souhaitez confier à l'équipe CBE.
                      </p>
                    </div>
                  </div>

                  <ClientAddRequestForm
                    onCreated={() => {
                      fetchClientDemandes();
                      fetchClientProjects();
                      setActiveTab('demandes');
                    }}
                    onCancel={() => setActiveTab(ajoutOrigin)}
                  />
                </>
              )}

              {/* ====================================================
              TAB: DOCUMENTS
              ==================================================== */}
              {activeTab === 'documents' && (
                <>
                  <div className="client-category-tag">ESPACE DOCUMENTAIRE</div>
                  <div className="client-page-header-row">
                    <div>
                      <h1 className="client-page-title">Mes documents</h1>
                      <p className="client-page-subtitle">
                        Consultez les fichiers de vos projets. Le dépôt se fait depuis le détail d’un projet.
                      </p>
                    </div>
                  </div>

                  <DocumentFilters filters={documentFilters} onChange={setDocumentFilters} onReset={resetDocFilters} projects={projects} tasks={projects.flatMap(p=>(p.volets||[]).flatMap(v=>(v.taches||[]).map(t=>({...t,projetId:p.id}))))} steps={[...new Set(documents.map(d=>d.sujetId).filter(Boolean))].map(id=>({id,nom:`Étape ${id}`}))} />
                  <div className="client-doc-result-count"><Badge>{documentTotal} résultat{documentTotal>1?'s':''}</Badge></div>
                  {documentError&&<div className="client-alert error" role="alert">{documentError}<Button type="button" variant="secondary" size="sm" onClick={fetchClientDocuments}>Réessayer</Button></div>}
                  {documentsLoading?<div className="client-doc-skeletons"><Skeleton count={4} card/></div>:documents.length>0?<>
                    <div className="client-doc-table-wrap"><table className="client-doc-table"><thead><tr>{[['Nom','NOM_ASC'],['Projet',null],['Origine',null],['Déposé par',null],['Date',null],['Taille','TAILLE'],['Actions',null]].map(([label,sort])=><th key={label}>{sort?<button type="button" onClick={()=>setDocFilter('tri',sort)}>{label} ↕</button>:label}</th>)}</tr></thead><tbody>{documents.map(doc=><tr key={`${doc.resourceType||'DOC'}-${doc.id}`}><td><Icon name="file" size={15}/><strong>{doc.nom||'Document'}</strong></td><td>{doc.projetNom||'—'}</td><td><Badge>{doc.origine==='DEMANDE'?'Demande':doc.origine==='TACHE'?'Tâche':'Projet'}</Badge></td><td>{doc.deposeParNom||'Entreprise'}</td><td>{doc.createdAt?new Date(doc.createdAt).toLocaleDateString('fr-FR'):'—'}</td><td>{formatFileSize(doc.taille)}</td><td><Button type="button" variant="ghost" size="sm" onClick={()=>handleDownloadDocument(doc)}>Télécharger</Button><Button type="button" variant="ghost" size="sm" disabled={!isDocumentPreviewable(doc)} onClick={()=>openDocumentPreview(doc)}>Aperçu</Button></td></tr>)}</tbody></table></div>
                    <div className="client-doc-mobile-cards">{documents.map(doc=><article className="ui-card client-doc-mobile-card" key={`mobile-${doc.resourceType||'DOC'}-${doc.id}`}><strong>{doc.nom}</strong><span>{doc.projetNom||'Projet'}</span><span>{doc.deposeParNom||'Entreprise'} · {formatFileSize(doc.taille)}</span><div><Button variant="secondary" size="sm" type="button" onClick={()=>handleDownloadDocument(doc)}>Télécharger</Button><Button variant="ghost" size="sm" type="button" disabled={!isDocumentPreviewable(doc)} onClick={()=>openDocumentPreview(doc)}>Aperçu</Button></div></article>)}</div>
                    <div className="client-doc-pagination"><Button variant="secondary" size="sm" type="button" disabled={documentFilters.page<=0} onClick={()=>setDocumentFilters(p=>({...p,page:p.page-1}))}>Précédent</Button><span>Page {documentFilters.page+1} · {documentTotal} résultat{documentTotal>1?'s':''}</span><Button variant="secondary" size="sm" type="button" disabled={(documentFilters.page+1)*20>=documentTotal} onClick={()=>setDocumentFilters(p=>({...p,page:p.page+1}))}>Suivant</Button></div>
                  </>:<EmptyState title="Aucun document pour ces filtres" action={<Button type="button" variant="secondary" onClick={resetDocFilters}>Réinitialiser</Button>}>Ajustez les filtres pour afficher les documents disponibles.</EmptyState>}
                  {documentPreview&&<Modal open title={documentPreview.name} onClose={closeDocumentPreview} footer={<Button type="button" variant="secondary" onClick={closeDocumentPreview}>Fermer</Button>}>{documentPreview.type.startsWith('image/')?<img className="ui-document-preview-image" src={documentPreview.url} alt={documentPreview.name}/>:<iframe className="ui-document-preview-frame" src={documentPreview.url} title={documentPreview.name}/>}</Modal>}
                </>
              )}

              {/* ====================================================
              TAB: VUE D'ENSEMBLE
              ==================================================== */}
              {activeTab === 'overview' && (
                <>
                  <div className="client-welcome-hero">
                    <div>
                      <h2>Bienvenue, {clientFullName} 👋</h2>
                      <p>
                        Suivez en temps réel vos projets, validez les étapes qui vous sont soumises
                        et collaborez en toute sécurité avec votre équipe CBE dédiée.
                      </p>
                    </div>
                    <div className="client-welcome-shield">
                      <Icon name="shield" size={16} />
                      <span>Espace client sécurisé</span>
                    </div>
                  </div>

                  {/* KPI cards */}
                  <div className="client-kpi-grid">
                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#eff6ff', color: '#0284c7' }}>
                        <Icon name="folder" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">{projects.length}</div>
                        <div className="client-kpi-lbl">Projets suivis</div>
                      </div>
                    </div>

                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#fffbeb', color: '#d97706' }}>
                        <Icon name="check" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">{stepsToValidate}</div>
                        <div className="client-kpi-lbl">
                          Étape{stepsToValidate !== 1 ? 's' : ''} à valider
                        </div>
                      </div>
                    </div>

                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#ecfdf5', color: '#059669' }}>
                        <Icon name="calendar" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">{reunions.length}</div>
                        <div className="client-kpi-lbl">Réunions prévues</div>
                      </div>
                    </div>

                    <div className="client-kpi-card">
                      <div className="client-kpi-icon-wrap" style={{ backgroundColor: '#f5f3ff', color: '#7c3aed' }}>
                        <Icon name="file" size={20} />
                      </div>
                      <div>
                        <div className="client-kpi-val">
                          {projects.filter((p) => ['ACTIF', 'EN_COURS'].includes((p.statut || '').toUpperCase())).length}
                        </div>
                        <div className="client-kpi-lbl">Projets en cours</div>
                      </div>
                    </div>
                  </div>

                  {/* Quick access: recent projects + upcoming meetings */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '24px' }}>
                    {/* Recent projects */}
                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0 }}>Projets récents</h3>
                        <button
                          type="button"
                          style={{ border: 'none', background: 'transparent', color: '#0284c7', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                          onClick={() => setActiveTab('projets')}
                        >
                          Voir tout &rarr;
                        </button>
                      </div>

                      {loading ? (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>Chargement...</div>
                      ) : projects.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {projects.slice(0, 3).map((p) => {
                            const { label } = getStatusBadge(p.statut);
                            return (
                              <div
                                key={p.id}
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', border: '1px solid #f1f5f9', borderRadius: '8px', cursor: 'pointer' }}
                                onClick={() => openProject(p)}
                              >
                                <div>
                                  <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{p.nom}</strong>
                                  <div style={{ fontSize: '12px', color: '#64748b' }}>Manager : {p.managerNom || '—'}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <span style={{ fontSize: '12px', color: '#0284c7', fontWeight: 700 }}>{p.avancement || 0}%</span>
                                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>{label}</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px', padding: '20px 0' }}>
                          Aucun projet rattaché à votre compte.
                        </div>
                      )}
                    </div>

                    {/* Upcoming meetings */}
                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0 }}>Prochains rendez-vous</h3>
                        <button
                          type="button"
                          style={{ border: 'none', background: 'transparent', color: '#0284c7', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                          onClick={() => setActiveTab('reunions')}
                        >
                          Calendrier &rarr;
                        </button>
                      </div>

                      {reunionsLoading ? (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>Chargement...</div>
                      ) : reunions.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {reunions.slice(0, 3).map((r) => (
                            <div
                              key={r.id}
                              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', border: '1px solid #f1f5f9', borderRadius: '8px' }}
                            >
                              <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: '#eff6ff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#0284c7', flexShrink: 0 }}>
                                <strong style={{ fontSize: '14px', lineHeight: 1 }}>{r.day}</strong>
                                <span style={{ fontSize: '8px', fontWeight: 700 }}>{r.month}</span>
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.titre}</div>
                                <div style={{ fontSize: '11.5px', color: '#64748b' }}>{r.time}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '13px', padding: '20px 0' }}>
                          Aucune réunion planifiée.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* ====================================================
              TAB: PARAMÈTRES
              ==================================================== */}
              {(activeTab === 'profil' || activeTab === 'settings') && (
                <section className="client-profile-page" aria-labelledby="client-profile-title">
                  <header className="client-profile-heading">
                    <div><div className="client-category-tag">COMPTE</div><h1 className="client-page-title" id="client-profile-title">Mon profil</h1><p>Gérez vos informations, votre sécurité et vos préférences.</p></div>
                  </header>
                  {profileLoadError && <div className="client-profile-load-error" role="alert"><span>{profileLoadError}</span><Button type="button" variant="secondary" size="sm" onClick={loadClientProfile}>Réessayer</Button></div>}
                  {profileLoading ? <div className="client-profile-loading" role="status"><Skeleton count={4} card/><span>Chargement du profil…</span></div> : (
                    <div className="client-profile-layout">
                      <aside className="client-profile-aside">
                        <section className="client-profile-identity client-profile-panel">
                          <div className="client-profile-avatar" aria-hidden="true">{profileInitials || 'C'}</div>
                          <h2>{profileFullName}</h2>
                          <Badge className="client-profile-role-badge">Client</Badge>
                          <p className="client-profile-company">{profileInfo.raisonSociale || profileInfo.nomEntreprise || user?.raisonSociale || 'Entreprise non renseignée'}</p>
                        </section>
                        <section className="client-profile-panel">
                          <div className="client-profile-panel-title"><Icon name="users" size={17}/><h2>Votre interlocuteur</h2></div>
                          {managerContact ? <div className="client-profile-contact"><strong>{managerContact.managerNom || 'Manager principal'}</strong><span>{managerContact.managerEmail || 'Adresse e-mail non renseignée'}</span><small>{managerContact.nom || 'Projet associé'}</small></div> : <p className="client-profile-muted">Votre interlocuteur sera indiqué dès qu’un manager sera affecté à un projet.</p>}
                        </section>
                        <section className="client-profile-panel client-profile-activity">
                          <div className="client-profile-panel-title"><Icon name="clock" size={17}/><h2>Activité du compte</h2></div>
                          <span>Dernière connexion</span><strong>{formatProfileDate(profileInfo.derniereConnexion)}</strong>
                        </section>
                      </aside>

                      <div className="client-profile-content">
                        <form className="client-profile-panel client-profile-form" onSubmit={handleSaveProfile} noValidate>
                          <div className="client-profile-section-heading"><div><h2>Informations personnelles</h2><p>Les champs de contact peuvent être mis à jour à tout moment.</p></div></div>
                          <div className="client-profile-fields">
                            <FormField label="Prénom" htmlFor="client-profile-first-name" error={profileErrors.prenom}>
                              <input id="client-profile-first-name" className="client-profile-input" type="text" autoComplete="given-name" minLength={2} maxLength={50} value={profileData.prenom} aria-invalid={Boolean(profileErrors.prenom)} onChange={(event) => setProfileData((previous) => ({ ...previous, prenom: event.target.value }))}/>
                            </FormField>
                            <FormField label="Nom" htmlFor="client-profile-last-name" error={profileErrors.nom}>
                              <input id="client-profile-last-name" className="client-profile-input" type="text" autoComplete="family-name" minLength={2} maxLength={50} value={profileData.nom} aria-invalid={Boolean(profileErrors.nom)} onChange={(event) => setProfileData((previous) => ({ ...previous, nom: event.target.value }))}/>
                            </FormField>
                            <FormField label="Téléphone" htmlFor="client-profile-phone" error={profileErrors.telephone} help="Format international, par exemple +33123456789.">
                              <input id="client-profile-phone" className="client-profile-input" type="tel" autoComplete="tel" inputMode="tel" placeholder="+33123456789" value={profileData.telephone} aria-invalid={Boolean(profileErrors.telephone)} onChange={(event) => setProfileData((previous) => ({ ...previous, telephone: event.target.value }))}/>
                            </FormField>
                            <FormField label="Adresse e-mail" htmlFor="client-profile-email" help="Pour modifier votre email, contactez votre interlocuteur.">
                              <div className="client-profile-locked-field"><Icon name="lock" size={15}/><input id="client-profile-email" className="client-profile-input" type="email" value={profileInfo.email || '—'} readOnly disabled/></div>
                            </FormField>
                            <FormField label="Entreprise" htmlFor="client-profile-company">
                              <div className="client-profile-locked-field"><Icon name="lock" size={15}/><input id="client-profile-company" className="client-profile-input" value={profileInfo.raisonSociale || profileInfo.nomEntreprise || '—'} readOnly disabled/></div>
                            </FormField>
                            <FormField label="Rôle" htmlFor="client-profile-role">
                              <div className="client-profile-locked-field"><Icon name="lock" size={15}/><input id="client-profile-role" className="client-profile-input" value="Client" readOnly disabled/></div>
                            </FormField>
                          </div>
                          <div className="client-profile-form-footer"><Button type="submit" disabled={!profileHasChanges || !profileValid || savingProfile} loading={savingProfile}>{savingProfile ? 'Enregistrement…' : 'Enregistrer'}</Button></div>
                        </form>

                        <form className="client-profile-panel client-profile-form" onSubmit={handleChangePassword} noValidate>
                          <div className="client-profile-section-heading"><div><h2>Sécurité</h2><p>Choisissez un mot de passe distinct de celui utilisé actuellement.</p></div></div>
                          <FormField label="Mot de passe actuel" htmlFor="client-password-current" error={passwordFieldError.current}>
                            <div className="client-profile-password-wrap"><input id="client-password-current" className="client-profile-input" type={passwordVisibility.current ? 'text' : 'password'} autoComplete="current-password" value={passwordData.motDePasseActuel} aria-invalid={Boolean(passwordFieldError.current)} onChange={(event) => { setPasswordData((previous) => ({ ...previous, motDePasseActuel: event.target.value })); setPasswordFieldError((previous) => ({ ...previous, current: '' })); }}/><Button type="button" variant="ghost" size="sm" aria-label={passwordVisibility.current ? 'Masquer le mot de passe actuel' : 'Afficher le mot de passe actuel'} onClick={() => setPasswordVisibility((previous) => ({ ...previous, current: !previous.current }))}><Icon name={passwordVisibility.current ? 'eyeOff' : 'eye'} size={17}/></Button></div>
                          </FormField>
                          <FormField label="Nouveau mot de passe" htmlFor="client-password-next" error={passwordFieldError.next}>
                            <div className="client-profile-password-wrap"><input id="client-password-next" className="client-profile-input" type={passwordVisibility.next ? 'text' : 'password'} autoComplete="new-password" value={passwordData.nouveauMotDePasse} aria-invalid={Boolean(passwordFieldError.next)} onChange={(event) => { setPasswordData((previous) => ({ ...previous, nouveauMotDePasse: event.target.value })); setPasswordFieldError((previous) => ({ ...previous, next: '' })); }}/><Button type="button" variant="ghost" size="sm" aria-label={passwordVisibility.next ? 'Masquer le nouveau mot de passe' : 'Afficher le nouveau mot de passe'} onClick={() => setPasswordVisibility((previous) => ({ ...previous, next: !previous.next }))}><Icon name={passwordVisibility.next ? 'eyeOff' : 'eye'} size={17}/></Button></div>
                          </FormField>
                          <div className={`client-password-strength client-password-strength--${passwordStrength}`} aria-label={`Force du mot de passe : ${passwordStrength} sur 5`}><div>{[0,1,2,3,4].map((index) => <span className={index < passwordStrength ? 'active' : ''} key={index}/>)}</div><small>{passwordStrength < 2 ? 'Faible' : passwordStrength < 4 ? 'Moyen' : passwordStrength === 4 ? 'Bon' : 'Fort'}</small></div>
                          <ul className="client-password-criteria" aria-label="Critères du mot de passe">
                            {[[passwordCriteria.length, '8 caractères minimum'], [passwordCriteria.uppercase, 'Une lettre majuscule'], [passwordCriteria.lowercase, 'Une lettre minuscule'], [passwordCriteria.number, 'Un chiffre'], [passwordCriteria.different, 'Différent de l’ancien mot de passe']].map(([valid, label]) => <li className={valid ? 'valid' : ''} key={label}><span aria-hidden="true">{valid ? '✓' : '○'}</span>{label}</li>)}
                          </ul>
                          <FormField label="Confirmer le nouveau mot de passe" htmlFor="client-password-confirm" error={passwordFieldError.confirm || (passwordData.confirmation && passwordData.confirmation !== passwordData.nouveauMotDePasse ? 'La confirmation ne correspond pas.' : '')}>
                            <div className="client-profile-password-wrap"><input id="client-password-confirm" className="client-profile-input" type={passwordVisibility.confirm ? 'text' : 'password'} autoComplete="new-password" value={passwordData.confirmation} aria-invalid={Boolean(passwordFieldError.confirm || (passwordData.confirmation && passwordData.confirmation !== passwordData.nouveauMotDePasse))} onChange={(event) => { setPasswordData((previous) => ({ ...previous, confirmation: event.target.value })); setPasswordFieldError((previous) => ({ ...previous, confirm: '' })); }}/><Button type="button" variant="ghost" size="sm" aria-label={passwordVisibility.confirm ? 'Masquer la confirmation' : 'Afficher la confirmation'} onClick={() => setPasswordVisibility((previous) => ({ ...previous, confirm: !previous.confirm }))}><Icon name={passwordVisibility.confirm ? 'eyeOff' : 'eye'} size={17}/></Button></div>
                          </FormField>
                          <p className="client-profile-muted">Dernière modification : {formatProfileDate(profileInfo.passwordChangedAt)}</p>
                          <div className="client-profile-form-footer"><Button type="submit" disabled={!passwordValid || savingPassword} loading={savingPassword}>{savingPassword ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}</Button></div>
                        </form>

                        <form className="client-profile-panel client-profile-form" onSubmit={handleSaveNotificationPreferences}>
                          <div className="client-profile-section-heading"><div><h2>Préférences de notification</h2><p>Choisissez les événements pour lesquels vous souhaitez être informé.</p></div></div>
                          <div className="client-profile-preferences">{NOTIFICATION_PREFERENCE_ITEMS.map(([key, label]) => <label className="client-profile-preference" key={key}><input type="checkbox" checked={Boolean(notificationPreferences[key])} onChange={(event) => setNotificationPreferences((previous) => ({ ...previous, [key]: event.target.checked }))}/><span>{label}</span></label>)}</div>
                          <div className="client-profile-form-footer"><Button type="submit" disabled={!notificationPreferencesChanged || savingPreferences} loading={savingPreferences}>{savingPreferences ? 'Enregistrement…' : 'Enregistrer les préférences'}</Button></div>
                        </form>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {/* ── Modal: Planifier une réunion ─────────────────────── */}
      {isMeetingModalOpen && (
        <div className="client-modal-backdrop" onClick={() => setIsMeetingModalOpen(false)}>
          <div className="client-modal-box client-meeting-modal" onClick={(e) => e.stopPropagation()}>
            <div className="client-modal-header">
              <h3 className="client-modal-title">Planifier une réunion sur votre projet</h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '18px' }}
                onClick={() => setIsMeetingModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMeeting}>
              <div className="client-modal-body">
                <p className="client-meeting-intro">La réunion sera rattachée à votre volet client. Les managers affectés au projet seront invités automatiquement.</p>
                <div className="client-form-group">
                  <label className="client-form-label">Projet concerné *</label>
                  {projects.length === 0 ? (
                    <p style={{ fontSize: '13px', color: '#ef4444', margin: 0 }}>
                      Aucun projet disponible. Vous devez être rattaché à un projet pour planifier une réunion.
                    </p>
                  ) : (
                    <select
                      className="client-form-select"
                      value={newMeetingData.projetId}
                      onChange={(e) => setNewMeetingData({ ...newMeetingData, projetId: e.target.value })}
                      required
                    >
                      <option value="">Sélectionnez un projet...</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code ? `${p.code} - ` : ''}{p.nom}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="client-form-group">
                  <label className="client-form-label">Objet / Titre de la réunion *</label>
                  <input
                    type="text"
                    className="client-form-input"
                    placeholder="Ex : Comité de pilotage, Revue d'étape..."
                    value={newMeetingData.titre}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, titre: e.target.value })}
                    required
                  />
                </div>

                <div className="client-meeting-date-grid">
                  <div className="client-meeting-date-card">
                    <label className="client-form-label">Début de la réunion *</label>
                    <input type="datetime-local" className="client-form-input" value={newMeetingData.dateDebut} onChange={(e) => setNewMeetingData({ ...newMeetingData, dateDebut: e.target.value })} min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} required />
                  </div>
                  <div className="client-meeting-date-card">
                    <label className="client-form-label">Fin de la réunion (facultative)</label>
                    <input type="datetime-local" className="client-form-input" value={newMeetingData.dateFin} onChange={(e) => setNewMeetingData({ ...newMeetingData, dateFin: e.target.value })} min={newMeetingData.dateDebut || undefined} />
                    <small>Si elle n'est pas renseignée, la durée par défaut est d'une heure.</small>
                  </div>
                </div>

                <fieldset className="client-meeting-format">
                  <legend className="client-form-label">Format de la réunion *</legend>
                  <label><input type="radio" name="client-meeting-type" checked={newMeetingData.type === 'EN_LIGNE'} onChange={() => setNewMeetingData({ ...newMeetingData, type: 'EN_LIGNE', lieuNom: '', lieuAdresse: '', lieuVille: '', lieuComplement: '' })} /> En ligne (Visio)</label>
                  <label><input type="radio" name="client-meeting-type" checked={newMeetingData.type === 'PRESENTIEL'} onChange={() => setNewMeetingData({ ...newMeetingData, type: 'PRESENTIEL', lienVisio: '' })} /> Présentiel</label>
                </fieldset>

                {newMeetingData.type === 'EN_LIGNE' ? (
                  <div className="client-form-group">
                    <label className="client-form-label">Lien de visioconférence (Meet, Teams, Zoom...) *</label>
                    <input type="url" className="client-form-input" placeholder="https://meet.google.com/..." value={newMeetingData.lienVisio} onChange={(e) => setNewMeetingData({ ...newMeetingData, lienVisio: e.target.value })} required />
                  </div>
                ) : (
                  <div className="client-meeting-location">
                    <strong>Informations du lieu (Présentiel)</strong>
                    <div className="client-form-group"><label className="client-form-label">Nom du lieu ou de la salle *</label><input className="client-form-input" value={newMeetingData.lieuNom} onChange={(e) => setNewMeetingData({ ...newMeetingData, lieuNom: e.target.value })} required /></div>
                    <div className="client-meeting-location-grid">
                      <div className="client-form-group"><label className="client-form-label">Adresse *</label><input className="client-form-input" value={newMeetingData.lieuAdresse} onChange={(e) => setNewMeetingData({ ...newMeetingData, lieuAdresse: e.target.value })} required /></div>
                      <div className="client-form-group"><label className="client-form-label">Ville *</label><input className="client-form-input" value={newMeetingData.lieuVille} onChange={(e) => setNewMeetingData({ ...newMeetingData, lieuVille: e.target.value })} required /></div>
                    </div>
                    <div className="client-form-group"><label className="client-form-label">Complément d'accès (facultatif)</label><input className="client-form-input" value={newMeetingData.lieuComplement} onChange={(e) => setNewMeetingData({ ...newMeetingData, lieuComplement: e.target.value })} /></div>
                  </div>
                )}

                <div className="client-form-group">
                  <label className="client-form-label">Rappel automatique</label>
                  <select className="client-form-select" value={newMeetingData.rappelMinutes} onChange={(e) => setNewMeetingData({ ...newMeetingData, rappelMinutes: Number(e.target.value) })}>
                    <option value={15}>15 minutes avant le début</option><option value={30}>30 minutes avant le début</option><option value={60}>1 heure avant le début (recommandé)</option><option value={120}>2 heures avant le début</option><option value={1440}>24 heures avant le début</option>
                  </select>
                  <small>Les participants recevront un rappel par notification et par e-mail.</small>
                </div>

                <div className="client-form-group">
                  <label className="client-form-label">Ordre du jour / Notes</label>
                  <textarea
                    className="client-form-textarea"
                    rows={3}
                    placeholder="Précisez les points à aborder avec votre manager CBE..."
                    value={newMeetingData.description}
                    onChange={(e) => setNewMeetingData({ ...newMeetingData, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="client-modal-footer">
                <button type="button" className="client-btn-secondary" onClick={() => setIsMeetingModalOpen(false)}>
                  Annuler
                </button>
                <button type="submit" className="client-btn-primary" disabled={submittingMeeting || projects.length === 0}>
                  {submittingMeeting ? 'Planification...' : 'Confirmer la réunion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <Toast message={toast?.message} type={toast?.type} onClose={dismissToast}/>
    </div>
  );
}
