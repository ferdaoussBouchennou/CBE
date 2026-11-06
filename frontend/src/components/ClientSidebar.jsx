// src/components/ClientSidebar.jsx
import Logo from './Logo';
import Icon from './Icon';
import './ClientSidebar.css';

export default function ClientSidebar({
  activeTab,
  onSelectTab,
  onLogout,
  mobileOpen = false,
  onClose,
}) {
  const handleSelect = (tab) => {
    onSelectTab(tab);
    if (onClose) onClose();
  };

  return (
    <>
      {/* Overlay mobile (ferme le menu) */}
      <div
        className={`client-sidebar-backdrop ${mobileOpen ? 'visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className={`client-sidebar ${mobileOpen ? 'open' : ''}`}>
        {/* ── Top Logo Block ── */}
        <div className="client-sidebar-logo-header">
          <Logo height={32} />
          <button
            type="button"
            className="client-sidebar-close-btn"
            onClick={onClose}
            aria-label="Fermer le menu"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* ── Sidebar Navigation Body ── */}
        <div className="client-sidebar-body">
          <div className="client-sidebar-section-title">ESPACE CLIENT</div>

          <nav className="client-sidebar-nav">
            <button
              type="button"
              className={`client-sidebar-item ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => handleSelect('overview')}
            >
              <Icon name="grid" size={18} />
              <span>Vue d'ensemble</span>
            </button>

            <button
              type="button"
              className={`client-sidebar-item ${activeTab === 'projets' ? 'active' : ''}`}
              onClick={() => handleSelect('projets')}
            >
              <Icon name="folder" size={18} />
              <span>Mes projets</span>
            </button>

            <button
              type="button"
              className={`client-sidebar-item ${activeTab === 'reunions' ? 'active' : ''}`}
              onClick={() => handleSelect('reunions')}
            >
              <Icon name="calendar" size={18} />
              <span>Mes réunions</span>
            </button>

            <button
              type="button"
              className={`client-sidebar-item ${activeTab === 'demandes' ? 'active' : ''}`}
              onClick={() => handleSelect('demandes')}
            >
              <Icon name="send" size={18} />
              <span>Mes demandes</span>
            </button>

            <button
              type="button"
              className={`client-sidebar-item ${activeTab === 'documents' ? 'active' : ''}`}
              onClick={() => handleSelect('documents')}
            >
              <Icon name="file" size={18} />
              <span>Documents</span>
            </button>
          </nav>

          {/* ── Bottom Section ── */}
          <div className="client-sidebar-footer">
            <button
              type="button"
              className={`client-sidebar-item ${activeTab === 'profil' || activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => handleSelect('profil')}
            >
              <Icon name="user" size={18} />
              <span>Profil</span>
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
    </>
  );
}
