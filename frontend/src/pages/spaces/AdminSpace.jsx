// src/pages/spaces/AdminSpace.jsx
import { useCallback, useEffect, useState } from 'react';
import AppShell from '../../components/AppShell';
import AccountProfilePage from '../../components/AccountProfilePage';
import ProjectsPage from '../projects/ProjectsPage';
import PartnersPage from '../partners/PartnersPage';
import Clients from '../Clients';
import ManagersPage from '../managers/ManagersPage';
import ReunionsPage from '../reunions/ReunionsPage';
import WorkflowsPage from '../workflows/WorkflowsPage';
import DemandesPage from '../demandes/DemandesPage';
import MessagesEntreprisePage from '../messages/MessagesEntreprisePage';
import ManagerOverview from '../overview/ManagerOverview';
import HistoriquePage from '../historique/HistoriquePage';
import api from '../../api/axios';
import './AdminSpace.css';

export default function AdminSpace({ user, onLogout, onUserUpdated, defaultTab = 'overview' }) {
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).has('meetingId') ? 'reunions' : defaultTab);
  const [messageNonLus, setMessageNonLus] = useState(0);
  const [demandeReunion, setDemandeReunion] = useState(null);
  const [projectNavigation, setProjectNavigation] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const ouvrirReunionDemande = (demande) => { setDemandeReunion(demande); setActiveTab('reunions'); };

  const fetchMessageNonLus = useCallback(() => {
    api.get('/messages/entreprise/non-lus')
      .then((res) => setMessageNonLus(Number(res.data?.nonLus) || 0))
      .catch(() => setMessageNonLus(0));
  }, []);

  useEffect(() => {
    if (activeTab !== 'messages') fetchMessageNonLus();
  }, [activeTab, fetchMessageNonLus]);

  useEffect(() => {
    const load = () => api.get('/notifications').then((res) => setNotifications(Array.isArray(res.data) ? res.data : [])).catch(() => {});
    load(); const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => window.clearInterval(timer);
  }, []);
  const markAllRead = async () => { try { await api.patch('/notifications/lu'); setNotifications((items) => items.map((item) => ({ ...item, lu: true }))); } catch {} };
  const openNotification = async (item) => {
    if (!item.lu) { try { await api.patch(`/notifications/${item.id}/lu`); setNotifications((items) => items.map((notification) => notification.id === item.id ? { ...notification, lu: true } : notification)); } catch {} }
    if (item.type === 'REUNION') setActiveTab('reunions'); else if (item.type === 'DEMANDE') setActiveTab('demandes'); else if (item.type === 'ETAPE') setActiveTab('projets');
  };
  const handleGlobalSearch = (result) => {
    if (result.category === 'demandes') { setActiveTab('demandes'); return; }
    if (result.category === 'reunions') { setActiveTab('reunions'); return; }
    const projectId = result.category === 'projets' ? result.id : result.projetId;
    if (projectId) { setProjectNavigation({ projectId, tab: ({ taches: 'taches', documents: 'documents', messages: 'messages', reunions: 'meetings' })[result.category] || 'overview' }); setActiveTab('projets'); }
    else if (result.category === 'clients') setActiveTab('clients'); else if (result.category === 'partenaires') setActiveTab('partenaires'); else if (result.category === 'managers') setActiveTab('managers');
  };

  useEffect(() => {
    const poll = () => { if (document.visibilityState === 'visible') fetchMessageNonLus(); };
    const timer = window.setInterval(poll, 15000);
    document.addEventListener('visibilitychange', poll);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [fetchMessageNonLus]);


  return (
    <AppShell
      roleLabel="ESPACE ENTREPRISE" activeTab={activeTab} user={user} onLogout={onLogout}
      navItems={[
        { id: 'overview', label: "Vue d'ensemble", icon: 'grid' }, { id: 'projets', label: 'Projets', icon: 'folder' },
        { id: 'reunions', label: 'Réunions', icon: 'calendar' }, { id: 'demandes', label: 'Demandes', icon: 'send' },
        { id: 'messages', label: 'Messages', icon: 'message' }, { id: 'clients', label: 'Clients', icon: 'users' },
        { id: 'partenaires', label: 'Partenaires', icon: 'partner' }, { id: 'managers', label: 'Managers', icon: 'manager' },
        { id: 'workflows', label: 'Workflows', icon: 'workflow' }, { id: 'audit', label: "Journal d'audit", icon: 'shield' },
      ]}
      onNavigate={setActiveTab} breadcrumbRoot="Entreprise"
      breadcrumbCurrent={{ overview: "Vue d'ensemble", projets: projectNavigation?.projectId ? 'Détail du projet' : 'Projets', reunions: 'Réunions', demandes: 'Demandes', messages: 'Messages', clients: 'Clients', partenaires: 'Partenaires', managers: 'Managers', workflows: 'Workflows', audit: "Journal d'audit" }[activeTab] || 'Entreprise'}
      notifications={notifications} onNotificationClick={openNotification} onMarkAllRead={markAllRead} onSearchNavigate={handleGlobalSearch}
    >
        {activeTab === 'overview' && (
          <ManagerOverview
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
            onOpenProject={(projectId) => { setProjectNavigation({ projectId }); setActiveTab('projets'); }}
          />
        )}
        {activeTab === 'projets' && (
          <ProjectsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
            initialProjectId={projectNavigation?.projectId}
            initialTab={projectNavigation?.tab}
            onNavigationConsumed={() => setProjectNavigation(null)}
          />
        )}
        {activeTab === 'reunions' && (
          <ReunionsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
            initialDemandeReunion={demandeReunion}
            onDemandeReunionRetour={() => { setDemandeReunion(null); setActiveTab('demandes'); }}
          />
        )}
        {activeTab === 'demandes' && (
          <DemandesPage
            user={user}
            onLogout={onLogout}
            onPlanifierReunion={ouvrirReunionDemande}
          />
        )}
        {activeTab === 'messages' && (
          <MessagesEntreprisePage user={user} />
        )}
        {activeTab === 'partenaires' && (
          <PartnersPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'clients' && (
          <Clients
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'managers' && (
          <ManagersPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'workflows' && (
          <WorkflowsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'audit' && (
          <HistoriquePage user={user} onOpenProject={(projectId) => { setProjectNavigation({ projectId }); setActiveTab('projets'); }} />
        )}
        {activeTab === 'profil' && <AccountProfilePage user={user} onUserUpdated={onUserUpdated} role="ADMIN" />}
    </AppShell>
  );
}
