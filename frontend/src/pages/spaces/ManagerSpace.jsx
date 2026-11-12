// src/pages/spaces/ManagerSpace.jsx
import { useCallback, useEffect, useState } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import ManagerOverview from '../overview/ManagerOverview';
import ProjectsPage from '../projects/ProjectsPage';
import ReunionsPage from '../reunions/ReunionsPage';
import Clients from '../Clients';
import PartnersPage from '../partners/PartnersPage';
import WorkflowsPage from '../workflows/WorkflowsPage';
import DemandesPage from '../demandes/DemandesPage';
import MessagesEntreprisePage from '../messages/MessagesEntreprisePage';
import api from '../../api/axios';
import './AdminSpace.css';
import NetworkBanner from '../../components/ui/NetworkBanner';

export default function ManagerSpace({ user, onLogout, defaultTab = 'overview' }) {
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).has('meetingId') ? 'reunions' : defaultTab);
  const [messageNonLus, setMessageNonLus] = useState(0);
  const [demandeReunion, setDemandeReunion] = useState(null);
  const [projectNavigation, setProjectNavigation] = useState(null);
  const ouvrirReunionDemande = (demande) => { setDemandeReunion(demande); setActiveTab('reunions'); };
  // 'overview' | 'projets' | 'reunions' | 'clients' | 'partenaires' | 'workflows' | 'messages'

  const fetchMessageNonLus = useCallback(() => {
    api.get('/messages/entreprise/non-lus')
      .then((res) => setMessageNonLus(Number(res.data?.nonLus) || 0))
      .catch(() => setMessageNonLus(0));
  }, []);

  useEffect(() => {
    if (activeTab !== 'messages') fetchMessageNonLus();
  }, [activeTab, fetchMessageNonLus]);

  useEffect(() => {
    const poll = () => { if (document.visibilityState === 'visible') fetchMessageNonLus(); };
    const timer = window.setInterval(poll, 15000);
    document.addEventListener('visibilitychange', poll);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [fetchMessageNonLus]);


  return (
    <div className="admin-space-layout">
      <NetworkBanner />
      {/* ── Sidebar gauche avec les axes Manager ── */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={onLogout}
        user={user}
        messageNonLus={messageNonLus}
      />

      {/* ── Zone principale de contenu ── */}
      <div className="admin-space-content">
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

        {activeTab === 'clients' && (
          <Clients
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'partenaires' && (
          <PartnersPage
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
      </div>
    </div>
  );
}
