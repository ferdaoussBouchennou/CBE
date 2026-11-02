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
import './AdminSpace.css';

export default function AdminSpace({ user, onLogout, defaultTab = 'projets' }) {
  const [activeTab, setActiveTab] = useState(defaultTab); // 'projets' | 'reunions' | 'clients' | 'partenaires' | 'managers' | 'workflows'

  return (
    <div className="admin-space-layout">
      {/* ── Sidebar gauche avec les axes développés (Projets, Clients, Partenaires, Managers) ── */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={onLogout}
      />

      {/* ── Zone principale de contenu ── */}
      <div className="admin-space-content">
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
        {activeTab === 'demandes' && (
          <DemandesPage
            user={user}
            onLogout={onLogout}
          />
        )}
        {activeTab === 'workflows' && (
          <WorkflowsPage
            user={user}
            onLogout={onLogout}
          />
        )}
      </div>
    </div>
  );
}
