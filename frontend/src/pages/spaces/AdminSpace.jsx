// src/pages/spaces/AdminSpace.jsx
import { useState } from 'react';
import AdminSidebar from '../../components/AdminSidebar';
import PartnersPage from '../partners/PartnersPage';
import Clients from '../Clients';
import './AdminSpace.css';

export default function AdminSpace({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('partenaires'); // 'partenaires' | 'clients'

  return (
    <div className="admin-space-layout">
      {/* ── Sidebar gauche avec uniquement les axes développés (Clients & Partenaires) ── */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={onLogout}
      />

      {/* ── Zone principale de contenu ── */}
      <div className="admin-space-content">
        {activeTab === 'partenaires' ? (
          <PartnersPage
            user={user}
            onLogout={onLogout}
            onNavigateTab={setActiveTab}
          />
        ) : (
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
