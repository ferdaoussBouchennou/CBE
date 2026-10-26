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
          {/* Uniquement les axes développés pour l'instant : Clients & Partenaires */}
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
