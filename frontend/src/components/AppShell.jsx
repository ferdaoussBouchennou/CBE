import { useState } from 'react';
import ClientSidebar from './ClientSidebar';
import Icon from './Icon';
import NetworkBanner from './ui/NetworkBanner';
import SearchBox from './ui/SearchBox';
import './AppShell.css';

export default function AppShell({
  roleLabel,
  activeTab,
  navItems,
  onNavigate,
  user,
  onLogout,
  breadcrumbRoot,
  breadcrumbCurrent,
  onBreadcrumbRoot,
  notifications = [],
  onNotificationClick,
  onMarkAllRead,
  searchValue = '',
  onSearch,
  onSearchNavigate,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const unreadCount = notifications.filter((notification) => !notification.lu).length;
  const fullName = `${user?.prenom || ''} ${user?.nom || ''}`.trim() || 'Mon compte';
  const initials = `${user?.prenom?.[0] || ''}${user?.nom?.[0] || ''}`.toUpperCase() || 'P';
  const handleBreadcrumbRoot = onBreadcrumbRoot || (() => onNavigate?.('overview'));

  return (
    <div className="app-shell">
      <NetworkBanner />
      <ClientSidebar
        activeTab={activeTab}
        onSelectTab={onNavigate}
        onLogout={onLogout}
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        sectionTitle={roleLabel}
        navItems={navItems}
      />
      <div className="app-shell-main">
        <header className="app-shell-topbar">
          <div className="app-shell-topbar-left">
            <button className="app-shell-menu" type="button" onClick={() => setSidebarOpen(true)} aria-label="Ouvrir le menu"><Icon name="menu" size={20}/></button>
            <div className="app-shell-breadcrumb"><button type="button" onClick={handleBreadcrumbRoot} aria-label={`Retour à ${breadcrumbRoot}`}>{breadcrumbRoot}</button><b>›</b><strong>{breadcrumbCurrent}</strong></div>
          </div>
          <div className="app-shell-actions">
            <SearchBox onSelect={onSearchNavigate} onQuery={onSearch}/>
            <div className="app-shell-popover-wrap">
              <button className="app-shell-icon-button" type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} non lues` : ''}`} onClick={() => { setNotificationsOpen((open) => !open); setProfileOpen(false); }}><Icon name="bell" size={18}/>{unreadCount > 0 && <span className="app-shell-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button>
              {notificationsOpen && <section className="app-shell-notifications"><header><strong>Notifications</strong>{unreadCount > 0 && <button type="button" onClick={onMarkAllRead}>Tout marquer comme lu</button>}</header>{notifications.length ? notifications.map((notification) => <button key={notification.id} type="button" className={`app-shell-notification ${notification.lu ? '' : 'is-unread'}`} onClick={() => { onNotificationClick?.(notification); setNotificationsOpen(false); }}><strong>{notification.titre}</strong><span>{notification.message}</span></button>) : <p>Aucune notification pour le moment.</p>}</section>}
            </div>
            <div className="app-shell-popover-wrap">
              <button type="button" className="app-shell-profile" onClick={() => { setProfileOpen((open) => !open); setNotificationsOpen(false); }}><span className="app-shell-avatar">{initials}</span><span className="app-shell-user"><strong>{fullName}</strong><small>{roleLabel.replace('ESPACE ', '')}</small></span><Icon name="chevron" size={14}/></button>
              {profileOpen && <section className="app-shell-profile-menu"><button type="button" onClick={() => { onNavigate?.('profil'); setProfileOpen(false); }}><Icon name="user" size={15}/>Mon profil</button><button type="button" onClick={onLogout}><Icon name="logout" size={15}/>Se déconnecter</button></section>}
            </div>
          </div>
        </header>
        <div className="app-shell-content">{children}</div>
      </div>
    </div>
  );
}
