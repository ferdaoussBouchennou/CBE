// src/pages/spaces/AdminSpace.jsx
import { useState } from 'react';
import PartnersPage from '../partners/PartnersPage';
import Clients from '../Clients';

export default function AdminSpace({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('partners'); // 'partners' | 'clients'

  return (
    <div className="admin-space-root">
      {/* Barre de navigation / bascule onglets pour l'Admin */}
      <nav style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 24px',
        backgroundColor: '#0f172a',
        color: '#f8fafc',
        borderBottom: '1px solid #1e293b',
        position: 'sticky',
        top: 0,
        zIndex: 1000
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div style={{ fontWeight: '700', fontSize: '14px', letterSpacing: '0.8px', color: '#38bdf8' }}>
            PORTAIL ADMIN
          </div>
          <div style={{ display: 'flex', gap: '4px', background: '#1e293b', padding: '3px', borderRadius: '8px' }}>
            <button
              type="button"
              onClick={() => setActiveTab('partners')}
              style={{
                padding: '6px 16px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '13px',
                transition: 'all 0.15s ease',
                backgroundColor: activeTab === 'partners' ? '#0284c7' : 'transparent',
                color: activeTab === 'partners' ? '#ffffff' : '#94a3b8'
              }}
            >
              Partenaires
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('clients')}
              style={{
                padding: '6px 16px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '13px',
                transition: 'all 0.15s ease',
                backgroundColor: activeTab === 'clients' ? '#0284c7' : 'transparent',
                color: activeTab === 'clients' ? '#ffffff' : '#94a3b8'
              }}
            >
              Clients
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span style={{ fontSize: '13px', color: '#94a3b8' }}>
            {user?.prenom} {user?.nom} {user?.nomEntreprise ? `· ${user?.nomEntreprise}` : ''}
          </span>
          <button
            type="button"
            onClick={onLogout}
            style={{
              padding: '5px 12px',
              backgroundColor: '#1e293b',
              color: '#e2e8f0',
              border: '1px solid #334155',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            Déconnexion
          </button>
        </div>
      </nav>

      {activeTab === 'partners' ? (
        <PartnersPage user={user} onLogout={onLogout} />
      ) : (
        <Clients user={user} onLogout={onLogout} />
      )}
    </div>
  );
}
