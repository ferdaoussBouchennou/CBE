// src/components/Navbar.jsx
import { useState, useRef, useEffect, useMemo } from 'react';
import Icon from './Icon';
import './Navbar.css';

export default function Navbar({ currentTitle = 'Projets', user, onLogout, onSearch }) {
  const [searchValue, setSearchValue] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);

  const isAdmin = (user?.profil || '').toUpperCase() === 'ADMIN';
  const roleLabel = isAdmin ? 'Admin' : 'Manager';

  const userName = user
    ? `${user.prenom || ''} ${user.nom || ''}`.trim() || 'Nadia El Mansouri'
    : 'Nadia El Mansouri';

  const userInitials = useMemo(() => {
    if (!user) return 'NE';
    const p = user.prenom?.[0] || '';
    const n = user.nom?.[0] || '';
    return (p + n).toUpperCase() || 'NE';
  }, [user]);

  // Fermer le menu dropdown lors d'un clic extérieur
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchValue(val);
    if (onSearch) onSearch(val);
  };

  return (
    <header className="cbe-navbar">
      {/* ── Fil d'Ariane ── */}
      <div className="cbe-navbar-breadcrumb">
        <span className="crumb-root">Entreprise</span>
        <span className="crumb-separator">&gt;</span>
        <span className="crumb-current">{currentTitle}</span>
      </div>

      {/* ── Actions à droite ── */}
      <div className="cbe-navbar-actions">
        {/* Recherche globale */}
        <div className="cbe-navbar-search">
          <span className="search-icon">
            <Icon name="search" size={15} />
          </span>
          <input
            type="text"
            placeholder="Rechercher dans CBE..."
            value={searchValue}
            onChange={handleSearchChange}
          />
          <span className="shortcut-badge">⌘ K</span>
        </div>

        {/* Bouton Notifications */}
        <button
          type="button"
          className="cbe-navbar-icon-btn"
          title="Notifications"
          aria-label="Notifications"
        >
          <Icon name="bell" size={17} />
          <span className="cbe-notification-dot" />
        </button>

        {/* Profil utilisateur */}
        <div
          ref={userMenuRef}
          className="cbe-navbar-profile"
          onClick={() => setUserMenuOpen(!userMenuOpen)}
        >
          <div className="cbe-profile-avatar">{userInitials}</div>
          <div className="cbe-profile-info">
            <span className="cbe-profile-name">{userName}</span>
            <span className="cbe-profile-role">{roleLabel}</span>
          </div>
          <Icon name="chevron" size={14} />

          {userMenuOpen && (
            <div
              className="cbe-navbar-dropdown"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="cbe-dropdown-header">
                <strong>{userName}</strong>
                <span className="cbe-dropdown-email">{user?.email || 'admin@cbe.ma'}</span>
              </div>
              <div className="cbe-dropdown-divider" />
              <button
                type="button"
                className="cbe-dropdown-item cbe-dropdown-danger"
                onClick={() => {
                  setUserMenuOpen(false);
                  if (onLogout) onLogout();
                }}
              >
                <Icon name="logout" size={15} />
                <span>Se déconnecter</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

