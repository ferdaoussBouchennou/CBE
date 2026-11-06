// src/components/Navbar.jsx
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import api from '../api/axios';
import Icon from './Icon';
import './Navbar.css';

export default function Navbar({ currentTitle = 'Projets', user, onLogout, onSearch, onNavigateTab }) {
  const [searchValue, setSearchValue] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const userMenuRef = useRef(null);
  const notifMenuRef = useRef(null);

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

  // ── Chargement des notifications en temps réel (Polling toutes les 15s) ──
  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      if (Array.isArray(res.data)) {
        setNotifications(res.data);
      }
    } catch (err) {
      // Ignorer silencieusement en polling
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.lu).length;
  }, [notifications]);

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/lu');
      setNotifications((prev) => prev.map((n) => ({ ...n, lu: true })));
    } catch (err) {
      console.error('Erreur marquer tout lu:', err);
    }
  };

  const handleNotificationClick = async (n) => {
    try {
      if (!n.lu) {
        await api.patch(`/notifications/${n.id}/lu`);
        setNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, lu: true } : item))
        );
      }
    } catch {
      // ignore
    }
    setNotifMenuOpen(false);
    if (onNavigateTab) {
      if (n.type === 'REUNION') onNavigateTab('reunions');
      else if (n.type === 'DEMANDE') onNavigateTab('demandes');
      else if (n.type === 'ETAPE') onNavigateTab('projets');
    }
  };

  // Fermer les menus lors d'un clic extérieur
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target)) {
        setNotifMenuOpen(false);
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

        {/* Bouton Notifications avec Dropdown temps réel */}
        <div ref={notifMenuRef} className="cbe-notif-wrapper">
          <button
            type="button"
            className="cbe-navbar-icon-btn"
            title="Notifications"
            aria-label="Notifications"
            onClick={() => setNotifMenuOpen(!notifMenuOpen)}
          >
            <Icon name="bell" size={17} />
            {unreadCount > 0 ? (
              <span className="cbe-navbar-badge-count">{unreadCount > 99 ? '99+' : unreadCount}</span>
            ) : notifications.length > 0 ? (
              <span className="cbe-notification-dot" />
            ) : null}
          </button>

          {notifMenuOpen && (
            <div className="cbe-navbar-notif-menu">
              <div className="cbe-notif-header">
                <span className="cbe-notif-title">Notifications ({unreadCount} non lue{unreadCount > 1 ? 's' : ''})</span>
                {unreadCount > 0 && (
                  <button type="button" className="cbe-notif-mark-all" onClick={handleMarkAllRead}>
                    Tout marquer comme lu
                  </button>
                )}
              </div>

              <div className="cbe-notif-list">
                {notifications.length === 0 ? (
                  <p className="cbe-notif-empty">Aucune notification pour le moment.</p>
                ) : (
                  notifications.map((n) => {
                    const d = n.date ? new Date(n.date) : null;
                    const timeLabel = d
                      ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                      : '';

                    return (
                      <div
                        key={n.id}
                        className={`cbe-notif-item ${!n.lu ? 'unread' : ''}`}
                        onClick={() => handleNotificationClick(n)}
                      >
                        <div className="cbe-notif-item-top">
                          <span className="cbe-notif-item-title">{n.titre}</span>
                          <span className="cbe-notif-item-time">{timeLabel}</span>
                        </div>
                        <p className="cbe-notif-item-msg">{n.message}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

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

