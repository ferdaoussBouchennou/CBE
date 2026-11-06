// src/pages/spaces/PartenaireSpace.jsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import MeetingResponseActions from '../../components/MeetingResponseActions';
import MeetingJoinLink from '../../components/MeetingJoinLink';
import ProjectDetailPage from '../projects/ProjectDetailPage';
import { isMeetingClosedOrEnded } from '../../utils/meetings';
import './PartenaireSpace.css';

export default function PartenaireSpace({ user, onLogout }) {
  const [activeNav, setActiveNav] = useState('projects'); // 'projects' | 'reunions'
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  // Reunions state
  const [reunions, setReunions] = useState([]);
  const [reunionsLoading, setReunionsLoading] = useState(false);
  const [meetingTab, setMeetingTab] = useState('upcoming'); // 'upcoming' | 'past'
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
      const res = await api.get('/reunions');
      if (Array.isArray(res.data)) {
        setReunions(res.data);
      }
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

  const now = new Date();
  const upcomingReunions = useMemo(() => {
    return reunions.filter((r) => {
      return !isMeetingClosedOrEnded(r, now);
    });
  }, [reunions, now]);

  const pastReunions = useMemo(() => {
    return reunions.filter((r) => {
      return isMeetingClosedOrEnded(r, now);
    });
  }, [reunions, now]);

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

            {/* Sub-tabs: À venir / Passées */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
              <button
                type="button"
                className={`partner-nav-tab-btn ${meetingTab === 'upcoming' ? 'active' : ''}`}
                style={{ padding: '8px 16px', background: meetingTab === 'upcoming' ? '#0891b2' : '#ffffff', color: meetingTab === 'upcoming' ? '#ffffff' : '#475569', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                onClick={() => setMeetingTab('upcoming')}
              >
                À venir ({upcomingReunions.length})
              </button>
              <button
                type="button"
                className={`partner-nav-tab-btn ${meetingTab === 'past' ? 'active' : ''}`}
                style={{ padding: '8px 16px', background: meetingTab === 'past' ? '#0891b2' : '#ffffff', color: meetingTab === 'past' ? '#ffffff' : '#475569', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                onClick={() => setMeetingTab('past')}
              >
                Passées ({pastReunions.length})
              </button>
            </div>

            {reunionsLoading ? (
              <div className="partner-loading-box">
                <p>Chargement de vos réunions...</p>
              </div>
            ) : (() => {
              const displayed = meetingTab === 'upcoming' ? upcomingReunions : pastReunions;

              if (displayed.length === 0) {
                return (
                  <div className="partner-empty-box">
                    <div className="partner-empty-icon">
                      <Icon name="calendar" size={32} />
                    </div>
                    <h4>{meetingTab === 'upcoming' ? 'Aucune réunion à venir' : 'Aucune réunion passée'}</h4>
                    <p>
                      {meetingTab === 'upcoming'
                        ? 'Vous n\'avez aucune réunion planifiée pour le moment.'
                        : 'Aucune réunion passée dans votre historique.'}
                    </p>
                  </div>
                );
              }

              return (
                <div className="partner-meetings-stack">
                  {displayed.map((m) => {
                    const dDebut = m.dateDebut ? new Date(m.dateDebut) : null;
                    const dFin = m.dateFin ? new Date(m.dateFin) : null;
                    const dateStr = dDebut
                      ? dDebut.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
                      : 'Date non définie';
                    const timeStr = dDebut
                      ? `${dDebut.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                      : '';
                    const finStr = dFin
                      ? ` - ${dFin.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                      : '';

                    const isOnline = (m.type || '').toUpperCase() !== 'PRESENTIEL';
                    const isPlanifiee = (m.statut || '').toUpperCase() === 'PLANIFIEE';

                    const me = (m.participants || []).find((p) => String(p.userId) === String(user?.id));
                    const myResponse = me?.reponse;

                    return (
                      <div key={m.id} className="partner-meeting-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                                {m.titre}
                              </h4>
                              <span className={`partner-meeting-badge-type ${isOnline ? 'online' : 'presential'}`}>
                                <Icon name={isOnline ? 'external' : 'pin'} size={12} />
                                <span>{isOnline ? 'En ligne' : 'Présentiel'}</span>
                              </span>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '3px 8px',
                                borderRadius: '6px',
                                background: m.statut === 'ANNULEE' ? '#fee2e2' : (m.statut === 'CLOTUREE' ? '#f1f5f9' : '#ecfeff'),
                                color: m.statut === 'ANNULEE' ? '#dc2626' : (m.statut === 'CLOTUREE' ? '#64748b' : '#0891b2'),
                              }}>
                                {m.statut === 'ANNULEE' ? 'Annulée' : (m.statut === 'CLOTUREE' ? 'Clôturée' : 'Planifiée')}
                              </span>
                            </div>

                            <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                              <strong>{dateStr} {timeStr && `à ${timeStr}${finStr}`}</strong> · Projet : <strong>{m.projetNom || 'Projet'}</strong> · Organisé par <strong>{m.auteurNom || 'Manager CBE'}</strong>
                            </div>
                            {m.statut === 'ANNULEE' && (
                              <div className="meeting-cancellation-note"><strong>Réunion annulée</strong>{m.motifAnnulation ? ` — Motif : ${m.motifAnnulation}` : ' — Motif non renseigné.'}</div>
                            )}
                          </div>

                          {/* Invitations & Reponses */}
                          {isPlanifiee && (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                              <span style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                padding: '4px 10px',
                                borderRadius: '12px',
                                background: myResponse === 'ACCEPTE' ? '#dcfce7' : (myResponse === 'REFUSE' ? '#fee2e2' : '#fef9c3'),
                                color: myResponse === 'ACCEPTE' ? '#15803d' : (myResponse === 'REFUSE' ? '#b91c1c' : '#854d0e'),
                              }}>
                                {myResponse === 'ACCEPTE' ? 'Acceptée' : (myResponse === 'REFUSE' ? 'Déclinée' : 'En attente')}
                              </span>
                              {myResponse === 'REFUSE' && (
                                <p className="meeting-refusal-note"><strong>Votre motif :</strong> {me?.motifRefus || 'Motif non renseigné.'}</p>
                              )}
                              <MeetingResponseActions
                                meetingId={m.id}
                                response={myResponse || 'EN_ATTENTE'}
                                disabled={respondingMeetingId === m.id}
                                onRespond={handleRespondMeeting}
                              />
                            </div>
                          )}
                        </div>

                        {/* Location / Visio details */}
                        <div style={{ fontSize: '13px', paddingTop: '6px', borderTop: '1px solid #f1f5f9' }}>
                          {isOnline ? (
                            m.lienVisio && m.statut !== 'ANNULEE' ? (
                              <MeetingJoinLink meeting={m} style={{ color: '#0891b2', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <Icon name="external" size={13} />
                                <span>Rejoindre la visio : {m.lienVisio}</span>
                              </MeetingJoinLink>
                            ) : m.statut === 'ANNULEE' ? null : (
                              <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Lien de visio non renseigné</span>
                            )
                          ) : (
                            <div style={{ color: '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Icon name="pin" size={13} />
                              <span><strong>Lieu :</strong> {m.lieuNom} – {m.lieuAdresse}, {m.lieuVille} {m.lieuComplement && `(${m.lieuComplement})`}</span>
                            </div>
                          )}
                        </div>

                        {/* Description */}
                        {m.description && (
                          <div style={{ fontSize: '12.5px', color: '#475569', background: '#f8fafc', padding: '8px 12px', borderRadius: '6px' }}>
                            {m.description}
                          </div>
                        )}

                        {/* Compte-rendu */}
                        {m.compteRendu && (
                          <div className="partner-meeting-cr-box">
                            <strong style={{ fontSize: '12px', color: '#0e7490', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                              <Icon name="file" size={13} />
                              <span>Compte rendu rédigé par CBE :</span>
                            </strong>
                            <p style={{ margin: 0, fontSize: '12.5px', color: '#1e293b', whiteSpace: 'pre-wrap' }}>
                              {m.compteRendu}
                            </p>
                          </div>
                        )}
                        {!m.compteRendu && meetingTab === 'past' && (
                          <div style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                            Aucun compte rendu rédigé pour le moment.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}
      </main>
    </div>
  );
}
