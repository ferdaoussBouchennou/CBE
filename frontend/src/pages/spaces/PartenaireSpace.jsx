// src/pages/spaces/PartenaireSpace.jsx
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import MeetingsCompactList from '../../components/MeetingsCompactList';
import ProjectDetailPage from '../projects/ProjectDetailPage';
import './PartenaireSpace.css';

export default function PartenaireSpace({ user, onLogout }) {
  const [activeNav, setActiveNav] = useState(() => new URLSearchParams(window.location.search).has('meetingId') ? 'reunions' : 'projects'); // 'projects' | 'reunions'
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  // Reunions state
  const [reunions, setReunions] = useState([]);
  const [reunionsLoading, setReunionsLoading] = useState(false);
  const [respondingMeetingId, setRespondingMeetingId] = useState(null);

  // Notifications state
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const fetchPartnerProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/projects');
      if (Array.isArray(res.data)) {
        setProjects(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement projets partenaire:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPartnerReunions = useCallback(async () => {
    try {
      setReunionsLoading(true);
      let data = [];
      try {
        const res = await api.get('/reunions');
        data = Array.isArray(res.data) ? res.data : [];
      } catch (err) {
        console.error('Erreur chargement global des réunions partenaire:', err);
      }
      if (data.length === 0) {
        try {
          const projectsResponse = await api.get('/projects');
          const partnerProjects = Array.isArray(projectsResponse.data) ? projectsResponse.data : [];
          const results = await Promise.allSettled(partnerProjects.map((project) => api.get(`/reunions/projet/${project.id}`)));
          data = results.flatMap((result) => result.status === 'fulfilled' && Array.isArray(result.value.data) ? result.value.data : []);
        } catch (err) {
          console.error('Erreur de récupération des réunions par projet partenaire:', err);
        }
      }
      const unique = [...new Map(data.map((meeting) => [String(meeting.id), meeting])).values()];
      setReunions(unique);
    } catch (err) {
      console.error('Erreur chargement réunions partenaire:', err);
    } finally {
      setReunionsLoading(false);
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      if (Array.isArray(res.data)) setNotifications(res.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchPartnerProjects();
    fetchPartnerReunions();
    fetchNotifications();

    // Polling temps réel toutes les 15 secondes
    const interval = setInterval(() => {
      fetchNotifications();
      fetchPartnerReunions();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchPartnerProjects, fetchPartnerReunions, fetchNotifications]);

  const handleRespondMeeting = async (meetingId, reponse, motif = null) => {
    try {
      setRespondingMeetingId(meetingId);
      await api.patch(`/reunions/${meetingId}/repondre`, { reponse, motif });
      await fetchPartnerReunions();
      return true;
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la réponse à l\'invitation.');
      return false;
    } finally {
      setRespondingMeetingId(null);
    }
  };

  if (selectedProject) {
    return (
      <ProjectDetailPage
        project={selectedProject}
        onBack={() => {
          setSelectedProject(null);
          fetchPartnerProjects();
        }}
        onProjectUpdated={(updated) => {
          setSelectedProject(updated);
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
        currentUser={user}
      />
    );
  }

  const partnerFullName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() : 'Partenaire CBE';
  const enterpriseName = user?.nomEntreprise || user?.raisonSociale || 'Espace Partenaire';

  return (
    <div className="partner-space-container">
      {/* ── Top Header ────────────────────────────────────────── */}
      <header className="partner-header">
        <div className="partner-header-brand">
          <div className="partner-logo-badge">CBE</div>
          <div>
            <h1 className="partner-header-title">Espace Partenaire</h1>
            <p className="partner-header-subtitle">
              {enterpriseName} · Volets techniques isolés et collaboration sécurisée
            </p>
          </div>
        </div>

        <div className="partner-header-user">
          {/* ── Notification Bell ── */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="partner-btn-logout"
              style={{ padding: '8px 10px', position: 'relative' }}
              onClick={() => setNotifOpen(!notifOpen)}
              title="Notifications"
            >
              <Icon name="bell" size={16} />
              {notifications.filter((n) => !n.lu).length > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '-4px',
                  right: '-4px',
                  minWidth: '16px',
                  height: '16px',
                  borderRadius: '8px',
                  background: '#ef4444',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1.5px solid #ffffff'
                }}>
                  {notifications.filter((n) => !n.lu).length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div style={{
                position: 'absolute',
                top: '100%',
                right: 0,
                marginTop: '8px',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                boxShadow: '0 12px 28px -5px rgba(15, 23, 42, 0.15)',
                width: '320px',
                zIndex: 100,
                overflow: 'hidden'
              }}>
                <div style={{ padding: '10px 14px', background: '#fafafa', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '13px', color: '#0f172a' }}>
                    Notifications ({notifications.filter((n) => !n.lu).length})
                  </strong>
                  {notifications.filter((n) => !n.lu).length > 0 && (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: '#0891b2', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                      onClick={async () => {
                        await api.patch('/notifications/lu');
                        setNotifications((prev) => prev.map((n) => ({ ...n, lu: true })));
                      }}
                    >
                      Tout marquer comme lu
                    </button>
                  )}
                </div>
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {notifications.length === 0 ? (
                    <div style={{ padding: '24px 14px', textAlign: 'center', color: '#94a3b8', fontSize: '12.5px' }}>
                      Aucune notification
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: '10px 14px',
                          borderBottom: '1px solid #f8fafc',
                          background: n.lu ? '#ffffff' : '#f0fdfa',
                          cursor: 'pointer',
                          borderLeft: n.lu ? 'none' : '3px solid #0891b2'
                        }}
                        onClick={async () => {
                          if (!n.lu) {
                            await api.patch(`/notifications/${n.id}/lu`);
                            setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, lu: true } : item)));
                          }
                          setNotifOpen(false);
                          if (n.type === 'REUNION') setActiveNav('reunions');
                        }}
                      >
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0f172a' }}>{n.titre}</div>
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="partner-avatar">
            {(user?.prenom?.[0] || 'P') + (user?.nom?.[0] || 'A')}
          </div>
          <div className="partner-user-meta">
            <span className="partner-user-name">{partnerFullName}</span>
            <span className="partner-user-role">Partenaire certifié</span>
          </div>
          <button
            type="button"
            className="partner-btn-logout"
            onClick={onLogout}
            title="Se déconnecter"
          >
            <Icon name="logout" size={15} />
            <span>Déconnexion</span>
          </button>
        </div>
      </header>

      {/* ── Main Dashboard ────────────────────────────────────── */}
      <main className="partner-main">
        {/* Welcome Banner */}
        <div className="partner-welcome-card">
          <div className="partner-welcome-text">
            <h2>Bienvenue, {user?.prenom || 'Cher Partenaire'}</h2>
            <p>
              Consultez vos volets techniques, suivez vos étapes de livraison,
              et collaborez en toute étanchéité avec l'équipe CBE (RG-06 Cloisonnement strict).
            </p>
          </div>
          <div className="partner-welcome-privacy-tag">
            <Icon name="shield" size={15} />
            <span>Accès cloisonné et confidentiel</span>
          </div>
        </div>

        {/* ── Navigation Tabs ────────────────────────────────── */}
        <nav className="partner-nav-tabs">
          <button
            type="button"
            className={`partner-nav-tab-btn ${activeNav === 'projects' ? 'active' : ''}`}
            onClick={() => setActiveNav('projects')}
          >
            <Icon name="folder" size={16} />
            <span>Mes Volets Partenaires ({projects.length})</span>
          </button>
          <button
            type="button"
            className={`partner-nav-tab-btn ${activeNav === 'reunions' ? 'active' : ''}`}
            onClick={() => setActiveNav('reunions')}
          >
            <Icon name="calendar" size={16} />
            <span>Mes Réunions ({reunions.length})</span>
          </button>
        </nav>

        {/* ── TAB: PROJETS ───────────────────────────────────── */}
        {activeNav === 'projects' && (
          <>
            <div className="partner-section-header">
              <div>
                <h3>Mes Volets Partenaires ({projects.length})</h3>
                <p>Sélectionnez un projet pour ouvrir votre volet dédié, suivre les étapes et demander une révision si besoin</p>
              </div>
            </div>

            {loading ? (
              <div className="partner-loading-box">
                <p>Chargement de vos volets partenaires...</p>
              </div>
            ) : projects.length > 0 ? (
              <div className="partner-projects-grid">
                {projects.map((p) => {
                  const initial = (p.nom?.[0] || 'P').toUpperCase();
                  const partnerVolet = (p.volets || []).find((v) => v.type === 'PARTENAIRE');
                  const hasPendingValidation = (partnerVolet?.etapes || []).some((e) => {
                    const st = (e.statut || '').toUpperCase();
                    if (st === 'VALIDEE' || st === 'REFUSEE') return false;
                    const r = (e.roleAutorise || '').toUpperCase();
                    const val = (e.validateur || '').toUpperCase();
                    if (r.includes('DOUBLE') || val.includes('DOUBLE')) return !e.valideParTiers;
                    return r === 'PARTENAIRE' || val.includes('PARTENAIRE');
                  });

                  return (
                    <div
                      key={p.id}
                      className="partner-project-card"
                      onClick={() => setSelectedProject(p)}
                    >
                      <div className="partner-prj-header">
                        <div className="partner-prj-avatar">{initial}</div>
                        <div className="partner-prj-titles">
                          <span className="partner-prj-code">{p.code || `PRJ-0${p.id}`}</span>
                          <h4 className="partner-prj-title">{p.nom}</h4>
                        </div>
                        <span className="partner-prj-status-pill">
                          {p.statut === 'EN_PAUSE' ? 'En pause' : (p.statut === 'ARCHIVE' || p.statut === 'CLOTURE') ? 'Archivé' : 'Actif'}
                        </span>
                      </div>

                      {hasPendingValidation && (
                        <div style={{
                          margin: '10px 0 6px 0',
                          padding: '6px 10px',
                          background: '#fff8ea',
                          border: '1px solid #fef08a',
                          borderRadius: '6px',
                          fontSize: '11.5px',
                          color: '#b25900',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}>
                          <Icon name="alertCircle" size={13} />
                          <span>Validation requise sur vos étapes</span>
                        </div>
                      )}

                      <p className="partner-prj-desc">
                        {p.description || 'Prestations techniques et coordination opérationnelle.'}
                      </p>

                      <div className="partner-prj-meta-grid">
                        <div>
                          <span className="partner-meta-label">Manager CBE</span>
                          <span className="partner-meta-value">{p.managerNom || 'Sarah Amrani'}</span>
                        </div>
                        <div>
                          <span className="partner-meta-label">Échéance</span>
                          <span className="partner-meta-value">{p.dateEcheance || '04 juin 2027'}</span>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="partner-prj-progress">
                        <div className="partner-prj-progress-head">
                          <span>Étapes validées</span>
                          <strong>{p.avancement || 0}%</strong>
                        </div>
                        <div className="partner-progress-track">
                          <div
                            className="partner-progress-fill"
                            style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                          />
                        </div>
                      </div>

                      <div className="partner-prj-footer">
                        <span>
                          {(partnerVolet?.etapes || []).length} étape(s) de workflow
                        </span>
                        <span className="partner-prj-arrow">
                          Consulter votre volet →
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="partner-empty-box">
                <div className="partner-empty-icon">
                  <Icon name="folder" size={32} />
                </div>
                <h4>Aucun volet partenaire assigné</h4>
                <p>
                  Aucun volet de projet ne vous est actuellement assigné.
                  L'entreprise CBE vous notifiera dès qu'une mission sera planifiée.
                </p>
              </div>
            )}
          </>
        )}

        {/* ── TAB: RÉUNIONS ──────────────────────────────────── */}
        {activeNav === 'reunions' && (
          <div>
            <div className="partner-section-header">
              <div>
                <h3>Mes Réunions ({reunions.length})</h3>
                <p>Consultez vos convocations, répondez aux invitations et accédez aux comptes rendus rédigés par CBE.</p>
              </div>
            </div>

            <MeetingsCompactList meetings={reunions} loading={reunionsLoading} currentUserId={user?.id} onRespond={handleRespondMeeting} />
          </div>
        )}
      </main>
    </div>
  );
}
