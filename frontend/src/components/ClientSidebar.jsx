// src/components/ClientSidebar.jsx
import Logo from './Logo';
import Icon from './Icon';
import './ClientSidebar.css';

export default function ClientSidebar({ activeTab, onSelectTab, onLogout }) {
  return (
    <aside className="client-sidebar">
      {/* ── Top Logo Block ── */}
      <div className="client-sidebar-logo-header">
        <Logo height={32} />
      </div>

      {/* ── Sidebar Navigation Body ── */}
      <div className="client-sidebar-body">
        <div className="client-sidebar-section-title">ESPACE ENTREPRISE</div>

        <nav className="client-sidebar-nav">
          <button
            type="button"
            className={`client-sidebar-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => onSelectTab('overview')}
          >
            <Icon name="grid" size={18} />
            <span>Vue d'ensemble</span>
          </button>

          <button
            type="button"
            className={`client-sidebar-item ${activeTab === 'projets' ? 'active' : ''}`}
            onClick={() => onSelectTab('projets')}
          >
            <Icon name="folder" size={18} />
            <span>Projets</span>
          </button>

          <button
            type="button"
            className={`client-sidebar-item ${activeTab === 'reunions' ? 'active' : ''}`}
            onClick={() => onSelectTab('reunions')}
          >
            <Icon name="calendar" size={18} />
            <span>Réunions</span>
          </button>

          <button
            type="button"
            className={`client-sidebar-item ${activeTab === 'demandes' ? 'active' : ''}`}
            onClick={() => onSelectTab('demandes')}
          >
            <Icon name="send" size={18} />
            <span>Demandes</span>
          </button>

          <button
            type="button"
            className={`client-sidebar-item ${activeTab === 'documents' ? 'active' : ''}`}
            onClick={() => onSelectTab('documents')}
          >
            <Icon name="file" size={18} />
            <span>Documents</span>
          </button>
        </nav>

        {/* ── Bottom Section ── */}
        <div className="client-sidebar-footer">
          <button
            type="button"
            className={`client-sidebar-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => onSelectTab('settings')}
          >
            <Icon name="settings" size={18} />
            <span>Paramètres</span>
          </button>

          <button
            type="button"
            className="client-sidebar-item client-sidebar-logout-btn"
            onClick={onLogout}
          >
            <Icon name="logout" size={18} />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
