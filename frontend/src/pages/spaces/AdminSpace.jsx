// src/pages/spaces/AdminSpace.jsx
import { useState } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import ProjectsPage from '../projects/ProjectsPage';
import PartnersPage from '../partners/PartnersPage';
import Clients from '../Clients';
import './AdminSpace.css';

export default function AdminSpace({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('projets'); // 'projets' | 'clients' | 'partenaires'

  return (
    <div className="admin-space-layout">
      {/* ── Sidebar gauche avec les axes développés (Projets, Clients & Partenaires) ── */}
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
      </div>
    </div>
  );
}
