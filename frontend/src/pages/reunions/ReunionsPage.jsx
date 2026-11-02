import Navbar from '../../components/Navbar';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import '../projects/projects.css';
import './ReunionsPage.css';

const emptyForm = {
  projetId: '',
  titre: '',
  description: '',
  dateDebut: '',
  dateFin: '',
  lienVisio: '',
  type: 'CONFERENCE',
  voletType: 'CLIENT'
};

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
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatTime(d) {
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function initials(prenom, nom) {
  return `${prenom?.[0] || ''}${nom?.[0] || ''}`.toUpperCase() || 'U';
}

function meetingStatus(r) {
  if (r.statut === 'ANNULEE') return { label: 'Annulée', className: 'annulee' };
  const participants = r.participants || [];
  if (participants.length > 0 && participants.every((p) => p.reponse === 'ACCEPTE')) {
    return { label: 'Confirmée', className: 'confirmee' };
  }
  return { label: 'En attente', className: 'attente' };
}

export default function ReunionsPage({ user, onLogout }) {
  const [reunions, setReunions] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [anchorDate, setAnchorDate] = useState(() => startOfDay(new Date()));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [openMenuId, setOpenMenuId] = useState(null);
  const menuRef = useRef(null);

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
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const meetingsOnDay = useCallback(
    (day) =>
      reunions.filter((r) => {
        const d = parseDate(r.dateDebut);
        return d && sameDay(d, day) && r.statut !== 'ANNULEE';
      }),
    [reunions]
  );

  const upcoming = useMemo(() => {
    const now = new Date();
    return reunions
      .filter((r) => r.statut !== 'ANNULEE' && parseDate(r.dateDebut) && parseDate(r.dateDebut) >= now)
      .sort((a, b) => parseDate(a.dateDebut) - parseDate(b.dateDebut));
  }, [reunions]);

  const calendarCells = useMemo(() => {
    const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const start = startOfWeekMonday(first);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [calendarMonth]);

  const handleOpenCreate = () => {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    const local = new Date(start.getTime() - start.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setFormData({
      ...emptyForm,
      projetId: projects[0]?.id || '',
      dateDebut: local
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.titre.trim() || !formData.projetId || !formData.dateDebut) {
      alert('Veuillez renseigner le projet, le titre et la date de début.');
      return;
    }
    try {
      setSubmitting(true);
      await api.post('/reunions', {
        projetId: Number(formData.projetId),
        titre: formData.titre.trim(),
        description: formData.description.trim(),
        dateDebut: formData.dateDebut,
        dateFin: formData.dateFin || null,
        lienVisio: formData.lienVisio.trim(),
        type: formData.type,
        voletType: formData.voletType
      });
      setIsModalOpen(false);
      await fetchReunions();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la planification de la réunion.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (reunionId, reponse) => {
    try {
      await api.patch(`/reunions/${reunionId}/repondre`, { reponse });
      setOpenMenuId(null);
      await fetchReunions();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la réponse.');
    }
  };

  const handleDelete = async (reunionId) => {
    if (!window.confirm('Voulez-vous vraiment annuler cette réunion ?')) return;
    try {
      await api.delete(`/reunions/${reunionId}`);
      setOpenMenuId(null);
      await fetchReunions();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de l’annulation.');
    }
  };

  return (
    <div className="projects-page-container">
      <Navbar currentTitle="Réunions" user={user} onLogout={onLogout} />

      <main className="projects-main-content">
        <div className="projects-header-section">
          <div className="projects-header-titles">
            <div className="reu-eyebrow">Calendrier</div>
            <h1>Réunions</h1>
            <p>
              { (user?.profil || '').toUpperCase() === 'MANAGER'
                ? 'Réunions de vos projets assignés, avec clients et partenaires concernés.'
                : 'Planifiez et centralisez les échanges de chaque volet.'}
            </p>
          </div>
          <button type="button" className="projects-btn-new" onClick={handleOpenCreate}>
            <Icon name="plus" size={16} />
            <span>Planifier une réunion</span>
          </button>
        </div>

        {error && (
          <div className="reu-error-banner">
            <p>{error}</p>
            <button type="button" className="projects-btn-secondary" onClick={fetchReunions}>
              Réessayer
            </button>
          </div>
        )}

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
            const hasMeetings = meetingsOnDay(day).length > 0;
            return (
              <button
                key={day.toISOString()}
                type="button"
                className={`reu-week-day ${selected ? 'selected' : ''} ${sameDay(day, today) ? 'today' : ''}`}
                onClick={() => setAnchorDate(startOfDay(day))}
              >
                <span className="reu-week-label">
                  {day.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}
                </span>
                <span className="reu-week-number">{day.getDate()}</span>
                {hasMeetings && <span className="reu-week-dot" />}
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

        <div className="reu-layout">
          <section className="reu-upcoming-card">
            <h2>À venir</h2>
            {loading ? (
              <p className="reu-muted">Chargement des réunions...</p>
            ) : upcoming.length === 0 ? (
              <p className="reu-muted">Aucune réunion à venir.</p>
            ) : (
              <div className="reu-upcoming-list">
                {upcoming.map((r) => {
                  const start = parseDate(r.dateDebut);
                  const end = parseDate(r.dateFin);
                  const status = meetingStatus(r);
                  const isPartner = (r.voletType || '').toUpperCase() === 'PARTENAIRE';
                  return (
                    <article key={r.id} className="reu-upcoming-item">
                      <div className="reu-upcoming-date">
                        <span className="reu-upcoming-day">{start.getDate()}</span>
                        <span className="reu-upcoming-month">
                          {start.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}
                        </span>
                      </div>

                      <div className="reu-upcoming-body">
                        <div className="reu-upcoming-time">
                          {formatTime(start)}
                          {end ? ` – ${formatTime(end)}` : ''}
                        </div>
                        <h3>{r.titre}</h3>
                        <p>
                          {r.projetNom}
                          {r.voletNom ? ` · ${r.voletNom}` : ''}
                        </p>
                      </div>

                      <div className="reu-upcoming-meta">
                        <div className="reu-avatars">
                          {(r.participants || []).slice(0, 3).map((p) => (
                            <span key={p.userId} className="reu-avatar" title={`${p.prenom} ${p.nom}`}>
                              {initials(p.prenom, p.nom)}
                            </span>
                          ))}
                        </div>
                        {r.avecNom && (
                          <span className="reu-with">
                            Avec <strong>{r.avecNom}</strong>
                          </span>
                        )}
                      </div>

                      <span className={`reu-status-pill ${status.className} ${isPartner ? 'partner' : ''}`}>
                        <span className="dot" />
                        {status.label}
                      </span>

                      <div className="reu-more-wrap" ref={openMenuId === r.id ? menuRef : null}>
                        <button
                          type="button"
                          className="reu-more-btn"
                          onClick={() => setOpenMenuId(openMenuId === r.id ? null : r.id)}
                          aria-label="Options"
                        >
                          •••
                        </button>
                        {openMenuId === r.id && (
                          <div className="reu-more-menu">
                            {r.lienVisio && (
                              <a href={r.lienVisio} target="_blank" rel="noreferrer">
                                Rejoindre visio
                              </a>
                            )}
                            <button type="button" onClick={() => handleRespond(r.id, 'ACCEPTE')}>
                              Accepter
                            </button>
                            <button type="button" onClick={() => handleRespond(r.id, 'REFUSE')}>
                              Refuser
                            </button>
                            <button type="button" className="danger" onClick={() => handleDelete(r.id)}>
                              Annuler
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="reu-mini-cal">
            <div className="reu-mini-cal-header">
              <strong>
                {calendarMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
              </strong>
              <div>
                <button type="button" onClick={() => setAnchorDate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}>‹</button>
                <button type="button" onClick={() => setAnchorDate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}>›</button>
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
                const hasPartner = dayMeetings.some((m) => (m.voletType || '').toUpperCase() === 'PARTENAIRE');
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    className={`reu-mini-day ${inMonth ? '' : 'out'} ${sameDay(day, today) ? 'is-today' : ''} ${sameDay(day, anchorDate) ? 'is-selected' : ''}`}
                    onClick={() => setAnchorDate(startOfDay(day))}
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
            <div className="reu-legend">
              <span><i className="client" /> Réunion client</span>
              <span><i className="partner" /> Réunion partenaire</span>
            </div>
          </aside>
        </div>
      </main>

      {isModalOpen && (
        <div className="reu-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="reu-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reu-modal-header">
              <h3>Planifier une réunion</h3>
              <button type="button" className="reu-modal-close" onClick={() => setIsModalOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="reu-modal-body">
                <div className="reu-form-group">
                  <label>Projet rattaché *</label>
                  <select
                    value={formData.projetId}
                    onChange={(e) => setFormData({ ...formData, projetId: e.target.value })}
                    required
                  >
                    <option value="">-- Sélectionner un projet --</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.code || `PRJ-0${p.id}`}] {p.nom}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="reu-form-group">
                  <label>Intitulé *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Comité de pilotage"
                    value={formData.titre}
                    onChange={(e) => setFormData({ ...formData, titre: e.target.value })}
                  />
                </div>
                <div className="reu-form-row">
                  <div className="reu-form-group">
                    <label>Début *</label>
                    <input
                      type="datetime-local"
                      required
                      value={formData.dateDebut}
                      onChange={(e) => setFormData({ ...formData, dateDebut: e.target.value })}
                    />
                  </div>
                  <div className="reu-form-group">
                    <label>Fin</label>
                    <input
                      type="datetime-local"
                      value={formData.dateFin}
                      onChange={(e) => setFormData({ ...formData, dateFin: e.target.value })}
                    />
                  </div>
                </div>
                <div className="reu-form-row">
                  <div className="reu-form-group">
                    <label>Volet</label>
                    <select
                      value={formData.voletType}
                      onChange={(e) => setFormData({ ...formData, voletType: e.target.value })}
                    >
                      <option value="CLIENT">Réunion client</option>
                      <option value="PARTENAIRE">Réunion partenaire</option>
                    </select>
                  </div>
                  <div className="reu-form-group">
                    <label>Type</label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    >
                      <option value="CONFERENCE">Visio</option>
                      <option value="PRESENTIELLE">Présentielle</option>
                    </select>
                  </div>
                </div>
                <div className="reu-form-group">
                  <label>Lien visio</label>
                  <input
                    type="url"
                    placeholder="https://meet.google.com/..."
                    value={formData.lienVisio}
                    onChange={(e) => setFormData({ ...formData, lienVisio: e.target.value })}
                  />
                </div>
                <div className="reu-form-group">
                  <label>Ordre du jour</label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="reu-modal-footer">
                <button type="button" className="reu-btn-secondary" onClick={() => setIsModalOpen(false)}>
                  Annuler
                </button>
                <button type="submit" className="reu-btn-primary" disabled={submitting}>
                  {submitting ? 'Planification...' : 'Planifier la réunion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
