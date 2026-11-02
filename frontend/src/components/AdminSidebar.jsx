// src/components/AdminSidebar.jsx
import Logo from './Logo';
import Icon from './Icon';
import './AdminSidebar.css';

export default function AdminSidebar({ activeTab, onSelectTab, onLogout }) {
  return (
    <aside className="admin-sidebar">
      {/* ── Top Logo block with white background (aligned with topbar) ── */}
      <div className="admin-sidebar-logo-header">
        <Logo height={32} />
      </div>

      {/* ── Sidebar Navigation Body ── */}
      <div className="admin-sidebar-body">
        <div className="admin-sidebar-section-title">ESPACE ENTREPRISE</div>

        <nav className="admin-sidebar-nav">
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'projets' ? 'active' : ''}`}
            onClick={() => onSelectTab('projets')}
          >
            <Icon name="folder" size={18} />
            <span>Projets</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'reunions' ? 'active' : ''}`}
            onClick={() => onSelectTab('reunions')}
          >
            <Icon name="calendar" size={18} />
            <span>Réunions</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'demandes' ? 'active' : ''}`}
            onClick={() => onSelectTab('demandes')}
          >
            <Icon name="send" size={18} />
            <span>Demandes</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'clients' ? 'active' : ''}`}
            onClick={() => onSelectTab('clients')}
          >
            <Icon name="users" size={18} />
            <span>Clients</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'partenaires' ? 'active' : ''}`}
            onClick={() => onSelectTab('partenaires')}
          >
            <Icon name="partner" size={18} />
            <span>Partenaires</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'managers' ? 'active' : ''}`}
            onClick={() => onSelectTab('managers')}
          >
            <Icon name="manager" size={18} />
            <span>Managers</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'workflows' ? 'active' : ''}`}
            onClick={() => onSelectTab('workflows')}
          >
            <Icon name="workflow" size={18} />
            <span>Workflows</span>
          </button>
        </nav>

        {/* ── Bottom Section ── */}
        <div className="admin-sidebar-footer">
          <button
            type="button"
            className="admin-sidebar-logout-btn"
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
