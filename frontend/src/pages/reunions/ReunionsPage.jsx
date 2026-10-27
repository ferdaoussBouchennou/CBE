// src/pages/reunions/ReunionsPage.jsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './ReunionsPage.css';

export default function ReunionsPage({ user, onLogout, onNavigateTab }) {
  const [reunions, setReunions] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState('toutes'); // 'toutes' | 'a_venir' | 'annulees'
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    projetId: '',
    titre: '',
    description: '',
    dateDebut: '',
    dateFin: '',
    lienVisio: '',
    type: 'CONFERENCE'
  });

  // Fetch all meetings
  const fetchReunions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/reunions');
      setReunions(res.data || []);
    } catch (err) {
      console.error('Erreur chargement réunions:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch projects for modal dropdown
  const fetchProjects = useCallback(async () => {
    try {
      const res = await api.get('/projects');
      setProjects(res.data || []);
      if (res.data && res.data.length > 0 && !formData.projetId) {
        setFormData((prev) => ({ ...prev, projetId: res.data[0].id }));
      }
    } catch (err) {
      console.error('Erreur chargement projets:', err);
    }
  }, [formData.projetId]);

  useEffect(() => {
    fetchReunions();
    fetchProjects();
  }, [fetchReunions, fetchProjects]);

  // Create meeting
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
        type: formData.type
      });
      setIsModalOpen(false);
      setFormData({
        projetId: projects[0]?.id || '',
        titre: '',
        description: '',
        dateDebut: '',
        dateFin: '',
        lienVisio: '',
        type: 'CONFERENCE'
      });
      await fetchReunions();
    } catch (err) {
      console.error('Erreur création réunion:', err);
      alert(err.response?.data?.error || 'Erreur lors de la planification de la réunion.');
    } finally {
      setSubmitting(false);
    }
  };

  // Answer meeting invitation (Accepter / Refuser)
  const handleRespond = async (reunionId, reponse) => {
    try {
      await api.patch(`/reunions/${reunionId}/repondre`, { reponse });
      await fetchReunions();
    } catch (err) {
      console.error('Erreur réponse invitation:', err);
      alert(err.response?.data?.error || 'Erreur lors de la réponse.');
    }
  };

  // Cancel meeting
  const handleDelete = async (reunionId) => {
    if (!window.confirm('Voulez-vous vraiment annuler cette réunion ?')) return;
    try {
      await api.delete(`/reunions/${reunionId}`);
      await fetchReunions();
    } catch (err) {
      console.error('Erreur annulation réunion:', err);
      alert(err.response?.data?.error || 'Erreur lors de l’annulation.');
    }
  };

  // Filtered list
  const filteredReunions = useMemo(() => {
    const now = new Date();
    return reunions.filter((r) => {
      // Tab filter
      if (filterTab === 'a_venir') {
        if (r.statut === 'ANNULEE') return false;
        if (r.dateDebut && new Date(r.dateDebut) < now) return false;
      } else if (filterTab === 'annulees') {
        if (r.statut !== 'ANNULEE') return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = r.titre?.toLowerCase().includes(q);
        const matchesProj = r.projetNom?.toLowerCase().includes(q);
        const matchesDesc = r.description?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesProj && !matchesDesc) return false;
      }
      return true;
    });
  }, [reunions, filterTab, searchQuery]);

  // KPIs
  const now = new Date();
  const totalCount = reunions.length;
  const upcomingCount = reunions.filter(
    (r) => r.statut !== 'ANNULEE' && r.dateDebut && new Date(r.dateDebut) >= now
  ).length;
  const visioCount = reunions.filter((r) => r.type === 'CONFERENCE' || r.lienVisio).length;

  return (
    <div className="reu-page-container">
      {/* ── Top Bar ── */}
      <div className="reu-topbar">
        <div className="reu-breadcrumb">
          <span className="crumb-root">Accueil</span>
          <span className="crumb-separator">/</span>
          <span className="crumb-current">Réunions</span>
        </div>
        <div>
          <button type="button" className="reu-btn-primary" onClick={() => setIsModalOpen(true)}>
            <Icon name="plus" size={14} />
            <span>Planifier une réunion</span>
          </button>
        </div>
      </div>

      {/* ── Main Content ── */}
      <div className="reu-main-content">
        {/* Header Card */}
        <div className="reu-header-card">
          <div>
            <h1 className="reu-header-title">Réunions & Calendrier</h1>
            <p className="reu-header-desc">
              Coordination globale de l'entreprise. Visualisez et organisez les points d'étape avec les clients et partenaires.
            </p>
          </div>
          <button type="button" className="reu-btn-primary" onClick={() => setIsModalOpen(true)}>
            <Icon name="calendar" size={16} />
            <span>+ Nouvelle réunion</span>
          </button>
        </div>

        {/* Stats KPIs */}
        <div className="reu-stats-grid">
          <div className="reu-stat-card">
            <div className="reu-stat-icon">
              <Icon name="calendar" size={20} />
            </div>
            <div>
              <div className="reu-stat-value">{upcomingCount}</div>
              <div className="reu-stat-label">Réunions à venir</div>
            </div>
          </div>

          <div className="reu-stat-card">
            <div className="reu-stat-icon">
              <Icon name="users" size={20} />
            </div>
            <div>
              <div className="reu-stat-value">{totalCount}</div>
              <div className="reu-stat-label">Total programmées</div>
            </div>
          </div>

          <div className="reu-stat-card">
            <div className="reu-stat-icon">
              <Icon name="message" size={20} />
            </div>
            <div>
              <div className="reu-stat-value">{visioCount}</div>
              <div className="reu-stat-label">Conférences visio</div>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="reu-filter-bar">
          <div className="reu-filter-tabs">
            <button
              type="button"
              className={`reu-filter-tab ${filterTab === 'toutes' ? 'active' : ''}`}
              onClick={() => setFilterTab('toutes')}
            >
              Toutes ({reunions.length})
            </button>
            <button
              type="button"
              className={`reu-filter-tab ${filterTab === 'a_venir' ? 'active' : ''}`}
              onClick={() => setFilterTab('a_venir')}
            >
              À venir ({upcomingCount})
            </button>
            <button
              type="button"
              className={`reu-filter-tab ${filterTab === 'annulees' ? 'active' : ''}`}
              onClick={() => setFilterTab('annulees')}
            >
              Annulées
            </button>
          </div>

          <input
            type="text"
            className="reu-search-input"
            placeholder="Rechercher par titre ou projet..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Meetings List */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
            Chargement des réunions...
          </div>
        ) : filteredReunions.length > 0 ? (
          <div className="reu-list-grid">
            {filteredReunions.map((r) => {
              const dateObj = r.dateDebut ? new Date(r.dateDebut) : null;
              const monthStr = dateObj
                ? dateObj.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })
                : 'Date N/D';
              const timeStr = dateObj
                ? dateObj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                : '';

              return (
                <div key={r.id} className="reu-item-card">
                  <div className="reu-item-left">
                    <div className="reu-date-badge">
                      <div className="reu-date-month">{monthStr}</div>
                      <div className="reu-date-time">{timeStr}</div>
                    </div>

                    <div className="reu-item-details">
                      <div className="reu-item-tags">
                        <span className="reu-project-tag">
                          {r.projetNom || `Projet #${r.projetId}`}
                        </span>
                        <span className="reu-type-tag">
                          {r.type === 'PRESENTIELLE' ? 'Présentielle' : 'Conférence'}
                        </span>
                        <span
                          className={`reu-status-tag ${
                            r.statut === 'ANNULEE' ? 'annulee' : 'planifiee'
                          }`}
                        >
                          {r.statut}
                        </span>
                      </div>

                      <h3 className="reu-item-title">{r.titre}</h3>
                      {r.description && <p className="reu-item-desc">{r.description}</p>}

                      {r.participants && r.participants.length > 0 && (
                        <div className="reu-participants-row">
                          {r.participants.map((p) => {
                            const init = (p.prenom?.[0] || '') + (p.nom?.[0] || '');
                            return (
                              <div
                                key={p.userId}
                                className="reu-participant-pill"
                                title={`${p.prenom} ${p.nom} (${p.reponse || 'EN_ATTENTE'})`}
                              >
                                {init || 'U'}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="reu-item-actions">
                    {r.lienVisio && (
                      <a
                        href={r.lienVisio}
                        target="_blank"
                        rel="noreferrer"
                        className="reu-btn-secondary"
                        style={{ textDecoration: 'none' }}
                      >
                        Rejoindre visio
                      </a>
                    )}
                    <button
                      type="button"
                      className="reu-btn-success"
                      onClick={() => handleRespond(r.id, 'ACCEPTE')}
                      title="Accepter l'invitation"
                    >
                      Accepter
                    </button>
                    <button
                      type="button"
                      className="reu-btn-danger"
                      onClick={() => handleRespond(r.id, 'REFUSE')}
                      title="Refuser l'invitation"
                    >
                      Refuser
                    </button>
                    {r.statut !== 'ANNULEE' && (
                      <button
                        type="button"
                        className="reu-btn-secondary"
                        onClick={() => handleDelete(r.id)}
                        title="Annuler la réunion"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '60px 20px',
              textAlign: 'center',
              color: '#64748b'
            }}
          >
            <div style={{ marginBottom: '12px' }}>
              <Icon name="calendar" size={32} />
            </div>
            <h3 style={{ margin: '0 0 6px 0', color: '#0f172a' }}>Aucune réunion trouvée</h3>
            <p style={{ margin: 0, fontSize: '14px' }}>
              Aucune réunion ne correspond à vos filtres actuels.
            </p>
          </div>
        )}
      </div>

      {/* ── Modal: Planifier une réunion ── */}
      {isModalOpen && (
        <div className="reu-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="reu-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reu-modal-header">
              <h3>Planifier une réunion</h3>
              <button
                type="button"
                className="reu-modal-close"
                onClick={() => setIsModalOpen(false)}
              >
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
                  <label>Intitulé de la réunion *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Point d'étape hebdomadaire"
                    value={formData.titre}
                    onChange={(e) => setFormData({ ...formData, titre: e.target.value })}
                  />
                </div>

                <div className="reu-form-row">
                  <div className="reu-form-group">
                    <label>Date et heure de début *</label>
                    <input
                      type="datetime-local"
                      required
                      value={formData.dateDebut}
                      onChange={(e) => setFormData({ ...formData, dateDebut: e.target.value })}
                    />
                  </div>
                  <div className="reu-form-group">
                    <label>Date et heure de fin</label>
                    <input
                      type="datetime-local"
                      value={formData.dateFin}
                      onChange={(e) => setFormData({ ...formData, dateFin: e.target.value })}
                    />
                  </div>
                </div>

                <div className="reu-form-row">
                  <div className="reu-form-group">
                    <label>Type de réunion</label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    >
                      <option value="CONFERENCE">Conférence visio</option>
                      <option value="PRESENTIELLE">Présentielle</option>
                    </select>
                  </div>
                  <div className="reu-form-group">
                    <label>Lien Visio (optionnel)</label>
                    <input
                      type="url"
                      placeholder="https://meet.google.com/..."
                      value={formData.lienVisio}
                      onChange={(e) => setFormData({ ...formData, lienVisio: e.target.value })}
                    />
                  </div>
                </div>

                <div className="reu-form-group">
                  <label>Description / Ordre du jour</label>
                  <textarea
                    rows={3}
                    placeholder="Points abordés, livrables attendus..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="reu-modal-footer">
                <button
                  type="button"
                  className="reu-btn-secondary"
                  onClick={() => setIsModalOpen(false)}
                >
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
