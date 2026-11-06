// src/components/AdminSidebar.jsx
import Logo from './Logo';
import Icon from './Icon';
import './AdminSidebar.css';

export default function AdminSidebar({ activeTab, onSelectTab, onLogout, user, messageNonLus = 0 }) {
  const isManager = (user?.profil || '').toUpperCase() === 'MANAGER';

  return (
    <aside className="admin-sidebar">
      {/* ── Top Logo block with white background (aligned with topbar) ── */}
      <div className="admin-sidebar-logo-header">
        <Logo height={80} />
      </div>

      {/* ── Sidebar Navigation Body ── */}
      <div className="admin-sidebar-body">
        <div className="admin-sidebar-section-title">ESPACE ENTREPRISE</div>

        <nav className="admin-sidebar-nav">
          {/* 1. Vue d'ensemble */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => onSelectTab('overview')}
          >
            <Icon name="grid" size={18} />
            <span>Vue d'ensemble</span>
          </button>

          {/* 2. Projets */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'projets' ? 'active' : ''}`}
            onClick={() => onSelectTab('projets')}
          >
            <Icon name="folder" size={18} />
            <span>Projets</span>
          </button>

          {/* 3. Réunions */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'reunions' ? 'active' : ''}`}
            onClick={() => onSelectTab('reunions')}
          >
            <Icon name="calendar" size={18} />
            <span>Réunions</span>
          </button>

          {/* 4. Demandes */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'demandes' ? 'active' : ''}`}
            onClick={() => onSelectTab('demandes')}
          >
            <Icon name="send" size={18} />
            <span>Demandes</span>
          </button>

          {/* 4bis. Messages */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'messages' ? 'active' : ''}`}
            onClick={() => onSelectTab('messages')}
          >
            <Icon name="message" size={18} />
            <span>Messages</span>
            {messageNonLus > 0 && <span className="admin-sidebar-badge">{messageNonLus}</span>}
          </button>

          {/* 5. Clients */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'clients' ? 'active' : ''}`}
            onClick={() => onSelectTab('clients')}
          >
            <Icon name="users" size={18} />
            <span>Clients</span>
          </button>

          {/* 6. Partenaires */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'partenaires' ? 'active' : ''}`}
            onClick={() => onSelectTab('partenaires')}
          >
            <Icon name="partner" size={18} />
            <span>Partenaires</span>
          </button>

          {/* 7. Managers (Admin Only) */}
          {!isManager && (
            <button
              type="button"
              className={`admin-sidebar-item ${activeTab === 'managers' ? 'active' : ''}`}
              onClick={() => onSelectTab('managers')}
            >
              <Icon name="manager" size={18} />
              <span>Managers</span>
            </button>
          )}

          {/* 8. Workflows */}
          <button
            type="button"
            className={`admin-sidebar-item ${activeTab === 'workflows' ? 'active' : ''}`}
            onClick={() => onSelectTab('workflows')}
          >
            <Icon name="workflow" size={18} />
            <span>Workflows</span>
          </button>

          {/* 9. Journal d'audit (Admin Only) */}
          {!isManager && (
            <button
              type="button"
              className={`admin-sidebar-item ${activeTab === 'audit' ? 'active' : ''}`}
              onClick={() => onSelectTab('audit')}
            >
              <Icon name="shield" size={18} />
              <span>Journal d'audit</span>
            </button>
          )}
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
