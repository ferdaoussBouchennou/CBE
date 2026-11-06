// src/pages/spaces/AdminSpace.jsx
import { useState } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import ProjectsPage from '../projects/ProjectsPage';
import PartnersPage from '../partners/PartnersPage';
import Clients from '../Clients';
import ManagersPage from '../managers/ManagersPage';
import ReunionsPage from '../reunions/ReunionsPage';
import WorkflowsPage from '../workflows/WorkflowsPage';
import DemandesPage from '../demandes/DemandesPage';
import ManagerOverview from '../overview/ManagerOverview';
import HistoriquePage from '../historique/HistoriquePage';
import './AdminSpace.css';

export default function AdminSpace({ user, onLogout, defaultTab = 'overview' }) {
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).has('meetingId') ? 'reunions' : defaultTab);

  return (
    <div className="admin-space-layout">
      {/* ── Sidebar gauche Espace Entreprise ── */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={onLogout}
        user={user}
      />

      {/* ── Zone principale de contenu ── */}
      <div className="admin-space-content">
        {activeTab === 'overview' && (
          <ManagerOverview
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'projets' && (
          <ProjectsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'reunions' && (
          <ReunionsPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'demandes' && (
          <DemandesPage
            user={user}
            onLogout={onLogout}
          />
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
          <HistoriquePage user={user} onLogout={onLogout} />
        )}
      </div>
    </div>
  );
}
