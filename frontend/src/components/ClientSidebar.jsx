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
  sectionTitle = 'ESPACE CLIENT',
  navItems,
  showFooter = true,
}) {
  const items = navItems || [
    { id: 'overview', label: "Vue d'ensemble", icon: 'grid' },
    { id: 'projets', label: 'Mes projets', icon: 'folder' },
    { id: 'reunions', label: 'Mes réunions', icon: 'calendar' },
    { id: 'demandes', label: 'Mes demandes', icon: 'send' },
    { id: 'documents', label: 'Documents', icon: 'file' },
  ];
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
          <div className="client-sidebar-section-title">{sectionTitle}</div>

          <nav className="client-sidebar-nav">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`client-sidebar-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => handleSelect(item.id)}
              >
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* ── Bottom Section ── */}
          {showFooter && <div className="client-sidebar-footer">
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
          </div>}
        </div>
      </aside>
    </>
  );
}
