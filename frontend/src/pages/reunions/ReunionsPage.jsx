// src/pages/reunions/ReunionsPage.jsx
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Navbar from '../../components/Navbar';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import MeetingCardSummary from '../../components/MeetingCardSummary';
import ProjectDetailPage from '../projects/ProjectDetailPage';
import '../projects/projects.css';
import './ReunionsPage.css';
import { getEffectiveMeetingStatus, getMeetingEndDate, getMeetingTimeZone, isMeetingClosedOrEnded, parseMeetingDate } from '../../utils/meetings';
import MeetingForm from '../../components/MeetingForm';
import {Button,Toast,Modal} from '../../components/ui';

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function startOfWeekMonday(d) {
  const x = startOfDay(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(x, diff);
}

function sameDay(a, b) {
  if (!a || !b) return false;
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function parseDate(value, meeting) {
  if (!value) return null;
  return parseMeetingDate(value, getMeetingTimeZone(meeting));
}

function initials(prenom, nom) {
  return `${prenom?.[0] || ''}${nom?.[0] || ''}`.toUpperCase() || 'U';
}

export default function ReunionsPage({ user, onLogout, initialDemandeReunion, onDemandeReunionRetour }) {
  const role = (user?.role || '').toUpperCase();
  const profil = (user?.profil || '').toUpperCase();
  const isAdmin = profil === 'ADMIN' || (role === 'ENTREPRISE' && profil === 'ADMIN');
  const isManager = profil === 'MANAGER' || (role === 'ENTREPRISE' && profil === 'MANAGER');
  const isEntreprise = isAdmin || isManager;

  const [reunions, setReunions] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demandeForm, setDemandeForm] = useState(initialDemandeReunion || null);
  const [demandeFormData,setDemandeFormData]=useState(null);
  const [demandeFormError,setDemandeFormError]=useState('');
  const [demandeCreated,setDemandeCreated]=useState(false);
  const [toast,setToast]=useState('');
  const initializedRequestId=useRef(null);
  const demandeProject=useMemo(()=>demandeForm?.projetId?projects.find(p=>String(p.id)===String(demandeForm.projetId)):null,[demandeForm,projects]);

  // Date selection
  const [anchorDate, setAnchorDate] = useState(() => startOfDay(new Date()));
  const [filterDayActive, setFilterDayActive] = useState(false);

  // Filters
  const [filterProject, setFilterProject] = useState('ALL');
  const [filterVolet, setFilterVolet] = useState('ALL'); // 'ALL' | 'CLIENT' | 'PARTENAIRE'
  const [filterStatut, setFilterStatut] = useState('ALL'); // 'ALL' | 'PLANIFIEE' | 'CLOTUREE' | 'ANNULEE'
  const [filterType, setFilterType] = useState('ALL'); // 'ALL' | 'EN_LIGNE' | 'PRESENTIEL'
  const [activeSection, setActiveSection] = useState('UPCOMING'); // 'UPCOMING' | 'PAST' | 'ALL'

  // Navigation vers le projet au clic sur une réunion
  const [selectedProjectMeeting, setSelectedProjectMeeting] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get('projectId');
    const meetingId = params.get('meetingId');
    return projectId && meetingId ? { projectId, meetingId } : null;
  });

  const today = useMemo(() => startOfDay(new Date()), []);
  const weekStart = useMemo(() => startOfWeekMonday(anchorDate), [anchorDate]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const calendarMonth = useMemo(
    () => new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1),
    [anchorDate]
  );

  const fetchReunions = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get('/reunions');
      setReunions(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement réunions:', err);
      setError(err.response?.data?.error || 'Impossible de charger les réunions.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchProjects = useCallback(async () => {
    try {
      const res = await api.get('/projects');
      setProjects(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement projets:', err);
    }
  }, []);

  useEffect(() => {
    fetchReunions();
    fetchProjects();
  }, [fetchReunions, fetchProjects]);

  useEffect(() => {
    if (initialDemandeReunion) { setDemandeForm(initialDemandeReunion); setDemandeCreated(false); }
  }, [initialDemandeReunion]);

  useEffect(()=>{
    if(!demandeForm||initializedRequestId.current===demandeForm.id)return;
    if(demandeForm.projetId&&!demandeProject)return;
    const startDate=new Date(Date.now()+60*60000);startDate.setMinutes(Math.ceil(startDate.getMinutes()/15)*15,0,0);
    const asLocal=(d)=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
    const managerId=demandeProject?.managerId||demandeProject?.managerIds?.[0]||null;
    const clientVolet=demandeProject?.volets?.find(v=>v.type==='CLIENT');
    setDemandeFormData({titre:`Réunion — ${demandeForm.titre||'Demande'}`,start:asLocal(startDate),end:'',type:'EN_LIGNE',lienVisio:'',description:`Réunion liée à la demande : ${demandeForm.titre||''}`,lieuNom:'',lieuAdresse:'',lieuVille:'',lieuComplement:'',voletId:clientVolet?.id||null,participantIds:[demandeForm.clientId,managerId].filter(Boolean)});
    setDemandeFormError('');initializedRequestId.current=demandeForm.id;
  },[demandeForm,demandeProject]);

  const submitDemandeMeeting=async(_event,data)=>{
    try{
      setDemandeFormError('');
      await api.post(`/demandes/${demandeForm.id}/reunion`,{
        titre:data.titre,dateDebut:data.start,dateFin:data.end||null,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Africa/Casablanca',timeZoneOffsetMinutes:new Date().getTimezoneOffset(),
        lienVisio:data.type==='EN_LIGNE'?data.lienVisio:null,type:data.type,description:data.description||null,projetId:demandeForm.projetId||null,voletId:demandeForm.projetId?data.voletId:null,
        participantIds:data.participantIds,lieuNom:data.lieuNom,lieuAdresse:data.lieuAdresse,lieuVille:data.lieuVille,lieuComplement:data.lieuComplement,lieuLatitude:data.type==='PRESENTIEL'?data.lieuLatitude:null,lieuLongitude:data.type==='PRESENTIEL'?data.lieuLongitude:null,
      });
      setDemandeCreated(true);setToast('Réunion planifiée.');fetchReunions();
    }catch(error){setDemandeFormError(error.response?.data?.error||'Impossible de planifier la réunion.')}
  };
  const closeDemandeMeeting=()=>{setDemandeForm(null);setDemandeFormData(null);setDemandeCreated(false);initializedRequestId.current=null;onDemandeReunionRetour?.()};

  // Récupération des réunions pour un jour donné (pour affichage des points calendrier)
  const meetingsOnDay = useCallback(
    (day) =>
      reunions.filter((r) => {
        const d = parseDate(r.dateDebut, r);
        return d && sameDay(d, day) && r.statut !== 'ANNULEE';
      }),
    [reunions]
  );

  // Filtrage global selon les critères
  const filteredReunions = useMemo(() => {
    return reunions.filter((r) => {
      // Filtre Projet
      if (filterProject !== 'ALL' && String(r.projetId) !== String(filterProject)) {
        return false;
      }

      // Filtre Volet (uniquement pour Admin/Manager)
      if (isEntreprise && filterVolet !== 'ALL') {
        const vt = (r.voletType || 'CLIENT').toUpperCase();
        if (vt !== filterVolet) return false;
      }

      // Filtre Statut
      if (filterStatut !== 'ALL') {
        const st = getEffectiveMeetingStatus(r);
        if (st !== filterStatut) return false;
      }

      // Filtre Type (EN_LIGNE ou PRESENTIEL)
      if (filterType !== 'ALL') {
        const t = (r.type || '').toUpperCase();
        const isOnline = t !== 'PRESENTIEL' && t !== 'PRESENTIELLE';
        if (filterType === 'EN_LIGNE' && !isOnline) return false;
        if (filterType === 'PRESENTIEL' && isOnline) return false;
      }

      // Filtre Jour cliqué
      if (filterDayActive) {
        const d = parseDate(r.dateDebut, r);
        if (!d || !sameDay(d, anchorDate)) return false;
      }

      return true;
    });
  }, [reunions, filterProject, filterVolet, filterStatut, filterType, filterDayActive, anchorDate, isEntreprise]);

  // Séparation À venir / Passées
  const now = new Date();

  const upcomingMeetings = useMemo(() => {
    return filteredReunions
      .filter((r) => {
        const start = parseDate(r.dateDebut, r);
        return !isMeetingClosedOrEnded(r, now) && (!start || start > now);
      })
      .sort((a, b) => {
        const da = parseDate(a.dateDebut, a) || 0;
        const db = parseDate(b.dateDebut, b) || 0;
        return da - db;
      });
  }, [filteredReunions, now]);

  const pastMeetings = useMemo(() => {
    return filteredReunions
      .filter((r) => {
        return isMeetingClosedOrEnded(r, now);
      })
      .sort((a, b) => {
        const da = parseDate(a.dateDebut, a) || 0;
        const db = parseDate(b.dateDebut, b) || 0;
        return db - da; // plus récentes en premier
      });
  }, [filteredReunions, now]);

  const inProgressMeetings = useMemo(() => filteredReunions.filter((r) => {
    const start = parseDate(r.dateDebut, r);
    const end = getMeetingEndDate(r);
    return getEffectiveMeetingStatus(r, now) === 'PLANIFIEE' && start && start <= now && end && end > now;
  }), [filteredReunions, now]);

  const calendarCells = useMemo(() => {
    const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const start = startOfWeekMonday(first);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [calendarMonth]);

  const handleSelectDay = (day) => {
    setAnchorDate(startOfDay(day));
    setFilterDayActive(true);
  };

  const handleClearDayFilter = () => {
    setFilterDayActive(false);
  };

  const hasActiveFilters =
    filterProject !== 'ALL' ||
    filterVolet !== 'ALL' ||
    filterStatut !== 'ALL' ||
    filterType !== 'ALL' ||
    filterDayActive;

  const handleResetFilters = () => {
    setFilterProject('ALL');
    setFilterVolet('ALL');
    setFilterStatut('ALL');
    setFilterType('ALL');
    setFilterDayActive(false);
  };

  // Si l'utilisateur a cliqué sur une réunion, on ouvre le projet sur l'onglet Réunions
  if (selectedProjectMeeting) {
    return (
      <ProjectDetailPage
        projectId={selectedProjectMeeting.projectId}
        initialMeetingId={selectedProjectMeeting.meetingId}
        initialTab="meetings"
        onBack={() => {
          setSelectedProjectMeeting(null);
          fetchReunions();
        }}
        currentUser={user}
      />
    );
  }

  return (
    <div className="projects-page-container">
      <Navbar currentTitle="Réunions" user={user} onLogout={onLogout} />

      <main className="projects-main-content">
        {/* Header section : Pas de bouton "Planifier", consultation uniquement */}
        <div className="projects-header-section">
          <div className="projects-header-titles">
            <div className="reu-eyebrow">Calendrier</div>
            <h1>Réunions</h1>
            <p>
              {isAdmin
                ? 'Agenda global des réunions de l\'ensemble des projets de l\'entreprise (lecture seule).'
                : isManager
                ? 'Agenda global des réunions de vos projets assignés (lecture seule).'
                : 'Agenda global de vos réunions d\'échange (lecture seule).'}
            </p>
          </div>
        </div>

        {error && (
          <div className="reu-error-banner">
            <p>{error}</p>
            <button type="button" className="projects-btn-secondary" onClick={fetchReunions}>
              Réessayer
            </button>
          </div>
        )}

        {/* ── Barre de Filtres : Projet, Volet, Statut, Type ── */}
        <div className="reu-filters-bar">
          {/* Filtre Projet */}
          <div className="reu-filter-group">
            <span className="reu-filter-label">Projet :</span>
            <select
              className="reu-filter-select"
              value={filterProject}
              onChange={(e) => setFilterProject(e.target.value)}
            >
              <option value="ALL">Tous les projets</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `[${p.code}] ` : ''}{p.nom}
                </option>
              ))}
            </select>
          </div>

          {/* Filtre Volet (réservé Admin / Manager) */}
          {isEntreprise && (
            <div className="reu-filter-group">
              <span className="reu-filter-label">Volet :</span>
              <select
                className="reu-filter-select"
                value={filterVolet}
                onChange={(e) => setFilterVolet(e.target.value)}
              >
                <option value="ALL">Tous les volets</option>
                <option value="CLIENT">Volet client</option>
                <option value="PARTENAIRE">Volet partenaire</option>
              </select>
            </div>
          )}

          {/* Filtre Statut */}
          <div className="reu-filter-group">
            <span className="reu-filter-label">Statut :</span>
            <select
              className="reu-filter-select"
              value={filterStatut}
              onChange={(e) => setFilterStatut(e.target.value)}
            >
              <option value="ALL">Tous les statuts</option>
              <option value="PLANIFIEE">Planifiée</option>
              <option value="CLOTUREE">Clôturée</option>
              <option value="ANNULEE">Annulée</option>
            </select>
          </div>

          {/* Filtre Type */}
          <div className="reu-filter-group">
            <span className="reu-filter-label">Type :</span>
            <select
              className="reu-filter-select"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="ALL">Tous les types</option>
              <option value="EN_LIGNE">En ligne</option>
              <option value="PRESENTIEL">Présentiel</option>
            </select>
          </div>

          {/* Réinitialisation rapide */}
          {hasActiveFilters && (
            <button
              type="button"
              className="reu-btn-reset-filters"
              onClick={handleResetFilters}
            >
              <Icon name="close" size={12} />
              <span>Réinitialiser les filtres</span>
            </button>
          )}
        </div>

        {/* ── Bandeau semaine ── */}
        <div className="reu-week-strip">
          <button
            type="button"
            className="reu-week-nav"
            onClick={() => setAnchorDate(addDays(weekStart, -7))}
            aria-label="Semaine précédente"
          >
            ‹
          </button>
          {weekDays.map((day) => {
            const selected = sameDay(day, anchorDate);
            const dayMeetings = meetingsOnDay(day);
            const hasClient = dayMeetings.some((m) => (m.voletType || 'CLIENT').toUpperCase() !== 'PARTENAIRE');
            const hasPartner = isEntreprise && dayMeetings.some((m) => (m.voletType || '').toUpperCase() === 'PARTENAIRE');

            return (
              <button
                key={day.toISOString()}
                type="button"
                className={`reu-week-day ${selected ? 'selected' : ''} ${sameDay(day, today) ? 'today' : ''}`}
                onClick={() => handleSelectDay(day)}
                title={`Afficher les réunions du ${day.toLocaleDateString('fr-FR')}`}
              >
                <span className="reu-week-label">
                  {day.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}
                </span>
                <span className="reu-week-number">{day.getDate()}</span>
                {(hasClient || hasPartner) && (
                  <span className="reu-week-dots">
                    {hasClient && <i className="client" />}
                    {hasPartner && <i className="partner" />}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            className="reu-week-nav"
            onClick={() => setAnchorDate(addDays(weekStart, 7))}
            aria-label="Semaine suivante"
          >
            ›
          </button>
        </div>

        {/* ── Disposition principale : Liste + Calendrier mensuel ── */}
        <div className="reu-layout">
          {/* Section gauche : Liste des réunions */}
          <section className="reu-upcoming-card">
            {/* Header des sous-onglets : À venir / Passées */}
            <div className="reu-subtabs-row">
              <div className="reu-subtabs">
                <button
                  type="button"
                  className={`reu-subtab-btn ${activeSection === 'UPCOMING' ? 'active' : ''}`}
                  onClick={() => setActiveSection('UPCOMING')}
                >
                  <span>À venir</span>
                  <span style={{ fontSize: '11px', opacity: 0.85 }}>({upcomingMeetings.length})</span>
                </button>
                <button
                  type="button"
                  className={`reu-subtab-btn ${activeSection === 'IN_PROGRESS' ? 'active' : ''}`}
                  onClick={() => setActiveSection('IN_PROGRESS')}
                >
                  <span>En cours</span>
                  <span style={{ fontSize: '11px', opacity: 0.85 }}>({inProgressMeetings.length})</span>
                </button>
                <button
                  type="button"
                  className={`reu-subtab-btn ${activeSection === 'PAST' ? 'active' : ''}`}
                  onClick={() => setActiveSection('PAST')}
                >
                  <span>Passées</span>
                  <span style={{ fontSize: '11px', opacity: 0.85 }}>({pastMeetings.length})</span>
                </button>
                <button
                  type="button"
                  className={`reu-subtab-btn ${activeSection === 'ALL' ? 'active' : ''}`}
                  onClick={() => setActiveSection('ALL')}
                >
                  <span>Toutes</span>
                  <span style={{ fontSize: '11px', opacity: 0.85 }}>({filteredReunions.length})</span>
                </button>
              </div>

              {/* Tag si filtre jour actif */}
              {filterDayActive && (
                <div className="reu-day-active-pill">
                  <span>
                    Jour : {anchorDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearDayFilter}
                    title="Voir toutes les dates"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>

            {loading ? (
              <p className="reu-muted">Chargement des réunions...</p>
            ) : (() => {
              const displayed =
                activeSection === 'UPCOMING'
                  ? upcomingMeetings
          : activeSection === 'IN_PROGRESS'
                  ? inProgressMeetings
                  : activeSection === 'PAST'
                  ? pastMeetings
                  : filteredReunions;

              if (displayed.length === 0) {
                return (
                  <div style={{ textAlign: 'center', padding: '40px 10px', color: '#64748b' }}>
                    <p style={{ margin: '0 0 6px 0', fontSize: '14.5px', fontWeight: 600 }}>
                      {filterDayActive
                        ? 'Aucune réunion prévue pour ce jour.'
                        : activeSection === 'UPCOMING'
                        ? 'Aucune réunion planifiée à venir.'
                        : 'Aucune réunion passée.'}
                    </p>
                    {filterDayActive && (
                      <button
                        type="button"
                        className="projects-btn-secondary"
                        style={{ fontSize: '12px', marginTop: '6px' }}
                        onClick={handleClearDayFilter}
                      >
                        Afficher toutes les dates
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div className="reu-upcoming-list">
                  {displayed.map((r) => {
                    const st = getEffectiveMeetingStatus(r);
                    const inProgress = inProgressMeetings.some((meeting) => meeting.id === r.id);

                    return (
                      <article
                        key={r.id}
                        className={`reu-upcoming-item ${r.projetId ? 'reu-card-clickable' : ''}`}
                        onClick={() => { if (r.projetId) setSelectedProjectMeeting({ projectId: r.projetId, meetingId: r.id }); }}
                        title={r.projetId ? "Cliquer pour ouvrir l'onglet Réunions de ce projet" : r.demandeId ? `Réunion liée à la demande #${r.demandeId}` : undefined}
                      >
                        <div className="reu-upcoming-body" onClick={(e) => e.stopPropagation()}>
                          <MeetingCardSummary meeting={r} isEnterprise={isEntreprise} inProgress={inProgress} showProject />
                          {st === 'ANNULEE' && r.motifAnnulation && <p className="meeting-cancellation-note"><strong>Motif d’annulation :</strong> {r.motifAnnulation}</p>}
                        </div>

                        {/* Participants / Interlocuteur */}
                        <div className="reu-upcoming-meta">
                          <div className="reu-avatars">
                            {(r.participants || []).slice(0, 3).map((p) => (
                              <span key={p.userId} className="reu-avatar" title={`${p.prenom} ${p.nom}`}>
                                {initials(p.prenom, p.nom)}
                              </span>
                            ))}
                          </div>
                          {(r.avecNom || r.auteurNom) && (
                            <span className="reu-with">
                              Avec <strong>{r.avecNom || r.auteurNom}</strong>
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                          {r.compteRendu && (
                            <span style={{ fontSize: '11px', color: '#0284c7', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <Icon name="file" size={11} />
                              <span>CR rédigé</span>
                            </span>
                          )}
                        </div>

                        {/* Flèche indiquant l'ouverture du projet */}
                        <div style={{ color: '#94a3b8', fontSize: '14px', justifySelf: 'end' }}>
                          ›
                        </div>
                      </article>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          {/* Section droite : Mini calendrier mensuel */}
          <aside className="reu-mini-cal">
            <div className="reu-mini-cal-header">
              <strong>
                {calendarMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
              </strong>
              <div>
                <button
                  type="button"
                  onClick={() => setAnchorDate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                  title="Mois précédent"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => setAnchorDate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
                  title="Mois suivant"
                >
                  ›
                </button>
              </div>
            </div>

            <div className="reu-mini-cal-weekdays">
              {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                <span key={`${d}-${i}`}>{d}</span>
              ))}
            </div>

            <div className="reu-mini-cal-grid">
              {calendarCells.map((day) => {
                const inMonth = day.getMonth() === calendarMonth.getMonth();
                const dayMeetings = meetingsOnDay(day);
                const hasClient = dayMeetings.some((m) => (m.voletType || 'CLIENT').toUpperCase() !== 'PARTENAIRE');
                const hasPartner = isEntreprise && dayMeetings.some((m) => (m.voletType || '').toUpperCase() === 'PARTENAIRE');

                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    className={`reu-mini-day ${inMonth ? '' : 'out'} ${sameDay(day, today) ? 'is-today' : ''} ${sameDay(day, anchorDate) && filterDayActive ? 'is-selected' : ''}`}
                    onClick={() => handleSelectDay(day)}
                    title={`Filtrer les réunions du ${day.toLocaleDateString('fr-FR')}`}
                  >
                    {day.getDate()}
                    <span className="reu-mini-dots">
                      {hasClient && <i className="client" />}
                      {hasPartner && <i className="partner" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Légende : STRICTEMENT filtrée selon le rôle */}
            <div className="reu-legend">
              <span><i className="client" /> Réunion client</span>
              {isEntreprise && (
                <span><i className="partner" /> Réunion partenaire</span>
              )}
            </div>
          </aside>
        </div>
      </main>
      <Toast message={toast} onClose={()=>setToast('')} />
      {demandeForm&&demandeCreated?<Modal open title="Réunion planifiée" onClose={closeDemandeMeeting} footer={<Button type="button" onClick={closeDemandeMeeting}>Retour aux demandes</Button>}><p>La demande « {demandeForm.titre} » est au statut « Réunion planifiée ».</p></Modal>:null}
      {demandeForm&&!demandeCreated&&demandeFormData&&<MeetingForm mode="request" project={demandeProject} demand={demandeForm} initialData={demandeFormData} onSubmit={submitDemandeMeeting} onCancel={closeDemandeMeeting} warning={demandeFormError} loading={false} currentUser={user} defaultAddress={user?.adresseEntreprise} />}
    </div>
  );
}
