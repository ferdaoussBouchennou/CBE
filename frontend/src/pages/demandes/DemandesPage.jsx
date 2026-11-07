import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './DemandesPage.css';

const BESOIN_LABELS = {
  TRANSFORMATION_DIGITALE: 'Transformation Digitale & Cloud',
  AUDIT_SECURITE: 'Audit & Sécurité des Systèmes',
  APPLICATION: 'Développement Applicatif',
  ERP_INTEGRATION: 'Intégration ERP & Métier',
};

function statusMeta(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'ACCEPTEE') return { cls: 'acceptee', label: 'Acceptée' };
  if (s === 'REFUSEE') return { cls: 'refusee', label: 'Refusée' };
  if (s === 'REUNION_FIXEE') return { cls: 'reunion', label: 'Réunion fixée' };
  if (s === 'REUNION_PLANIFIEE') return { cls: 'reunion', label: 'Réunion planifiée' };
  if (s === 'CONVERTIE_EN_PROJET') return { cls: 'convertie', label: 'Convertie en projet' };
  if (s === 'CONVERTIE_EN_TACHE') return { cls: 'convertie', label: 'Convertie en tâche' };
  return { cls: 'attente', label: 'En attente' };
}

function typeMeta(type) {
  return (type || '').toUpperCase() === 'EVOLUTION' ? "Demande d'évolution" : 'Demande de projet';
}

function fmtDt(dt) {
  if (!dt) return '—';
  const d = new Date(dt);
  if (isNaN(d.getTime())) return dt;
  return d.toLocaleString('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

/* ── Modale Réunion ─────────────────────────────────────────────── */
function ReunionModal({ demandeId, demandeTitle, onClose, onSuccess }) {
  const [form, setForm] = useState({
    titre: `Réunion – ${demandeTitle}`,
    dateDebut: '',
    dateFin: '',
    lienVisio: '',
    type: 'CONFERENCE',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titre.trim()) return setError('Le titre est obligatoire.');
    if (!form.dateDebut) return setError('La date et heure de début sont obligatoires.');
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        titre: form.titre.trim(),
        dateDebut: form.dateDebut,
        dateFin: form.dateFin || null,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Casablanca',
        timeZoneOffsetMinutes: new Date().getTimezoneOffset(),
        lienVisio: form.lienVisio.trim() || null,
        type: form.type,
        description: form.description.trim() || null,
      };
      const res = await api.post(`/demandes/${demandeId}/reunion`, payload);
      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de planifier la réunion.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dem-modal-overlay" onClick={onClose}>
      <div className="dem-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dem-modal-header">
          <h2>Fixer une réunion</h2>
          <button type="button" className="dem-modal-close" onClick={onClose}>✕</button>
        </div>

        <form className="dem-modal-form" onSubmit={handleSubmit}>
          {error && <div className="dem-modal-error">{error}</div>}

          <label>
            Titre de la réunion <span className="req">*</span>
            <input name="titre" value={form.titre} onChange={handleChange} placeholder="Ex : Réunion de cadrage" />
          </label>

          <div className="dem-modal-row">
            <label>
              Date et heure de début <span className="req">*</span>
              <input type="datetime-local" name="dateDebut" value={form.dateDebut} onChange={handleChange} />
            </label>
            <label>
              Date et heure de fin
              <input type="datetime-local" name="dateFin" value={form.dateFin} onChange={handleChange} />
            </label>
          </div>

          <label>
            Lien visioconférence
            <input name="lienVisio" value={form.lienVisio} onChange={handleChange} placeholder="https://meet.google.com/..." />
          </label>

          <label>
            Type
            <select name="type" value={form.type} onChange={handleChange}>
              <option value="CONFERENCE">Visioconférence</option>
              <option value="PRESENTIELLE">Présentielle</option>
            </select>
          </label>

          <label>
            Description / ordre du jour
            <textarea name="description" value={form.description} onChange={handleChange} rows={3} placeholder="Points à aborder…" />
          </label>

          <div className="dem-modal-footer">
            <button type="button" className="dem-btn-secondary" onClick={onClose} disabled={submitting}>
              Annuler
            </button>
            <button type="submit" className="dem-btn-confirm" disabled={submitting}>
              {submitting ? 'Envoi…' : 'Confirmer la réunion'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Modale Refus ──────────────────────────────────────────────── */
function RefusModal({ demandeId, onClose, onSuccess }) {
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!motif.trim()) return setError('Le motif de refus est obligatoire.');
    setError('');
    setSubmitting(true);
    try {
      const res = await api.patch(`/demandes/${demandeId}/statut`, {
        statut: 'REFUSEE',
        commentaire: motif.trim(),
      });
      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de refuser la demande.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dem-modal-overlay" onClick={onClose}>
      <div className="dem-modal dem-modal--sm" onClick={(e) => e.stopPropagation()}>
        <div className="dem-modal-header">
          <h2>Refuser la demande</h2>
          <button type="button" className="dem-modal-close" onClick={onClose}>✕</button>
        </div>

        <form className="dem-modal-form" onSubmit={handleSubmit}>
          {error && <div className="dem-modal-error">{error}</div>}

          <label>
            Motif de refus <span className="req">*</span>
            <textarea
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              rows={4}
              placeholder="Expliquer la raison du refus au client…"
              autoFocus
            />
          </label>

          <div className="dem-modal-footer">
            <button type="button" className="dem-btn-secondary" onClick={onClose} disabled={submitting}>
              Annuler
            </button>
            <button type="submit" className="dem-btn-refuse-confirm" disabled={submitting}>
              {submitting ? 'Envoi…' : 'Confirmer le refus'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Modale Conversion en projet ───────────────────────────────── */
function ConversionModal({ demande, managers, onClose, onSuccess }) {
  const [form, setForm] = useState({
    titre: demande?.titre || '',
    managerId: '',
    dateDebut: '',
    dateEcheance: demande?.echeanceSouhaitee || '',
    description: demande?.description || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titre.trim()) return setError('Le nom du projet est obligatoire.');
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        titre: form.titre.trim(),
        managerId: form.managerId ? Number(form.managerId) : null,
        dateDebut: form.dateDebut || null,
        dateEcheance: form.dateEcheance || null,
        description: form.description.trim() || null,
      };
      const res = await api.post(`/demandes/${demande.id}/convertir`, payload);
      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de convertir la demande.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dem-modal-overlay" onClick={onClose}>
      <div className="dem-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dem-modal-header">
          <h2>Convertir en projet</h2>
          <button type="button" className="dem-modal-close" onClick={onClose}>✕</button>
        </div>

        <form className="dem-modal-form" onSubmit={handleSubmit}>
          {error && <div className="dem-modal-error">{error}</div>}

          <label>
            Nom du projet <span className="req">*</span>
            <input name="titre" value={form.titre} onChange={handleChange} placeholder="Ex : Refonte du portail client" />
          </label>

          <label>
            Manager responsable
            <select name="managerId" value={form.managerId} onChange={handleChange}>
              <option value="">Affectation automatique</option>
              {managers.map((m) => (
                <option key={m.id} value={m.id}>{m.nom}{m.email ? ` — ${m.email}` : ''}</option>
              ))}
            </select>
          </label>

          <div className="dem-modal-row">
            <label>
              Date de début
              <input type="date" name="dateDebut" value={form.dateDebut} onChange={handleChange} />
            </label>
            <label>
              Échéance
              <input type="date" name="dateEcheance" value={form.dateEcheance} onChange={handleChange} />
            </label>
          </div>

          <label>
            Description
            <textarea name="description" value={form.description} onChange={handleChange} rows={3} placeholder="Contexte et périmètre du projet…" />
          </label>

          <div className="dem-modal-footer">
            <button type="button" className="dem-btn-secondary" onClick={onClose} disabled={submitting}>
              Annuler
            </button>
            <button type="submit" className="dem-btn-confirm" disabled={submitting}>
              {submitting ? 'Conversion…' : 'Créer le projet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Modale Conversion en tâche (évolution acceptée) ───────────── */
function ConversionTacheModal({ demande, onClose, onSuccess }) {
  const [form, setForm] = useState({
    titre: demande?.titre || '',
    description: demande?.description || '',
    dateEcheance: demande?.echeanceSouhaitee || '',
    priorite: 'NORMALE',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titre.trim()) return setError('Le titre de la tâche est obligatoire.');
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        titre: form.titre.trim(),
        description: form.description.trim() || null,
        dateEcheance: form.dateEcheance || null,
        priorite: form.priorite,
      };
      const res = await api.post(`/demandes/${demande.id}/convertir-tache`, payload);
      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de convertir la demande en tâche.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dem-modal-overlay" onClick={onClose}>
      <div className="dem-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dem-modal-header">
          <h2>Convertir en tâche</h2>
          <button type="button" className="dem-modal-close" onClick={onClose}>✕</button>
        </div>

        <form className="dem-modal-form" onSubmit={handleSubmit}>
          {error && <div className="dem-modal-error">{error}</div>}

          {demande?.projetNom && (
            <p className="dem-desc">
              Projet concerné : <strong>{demande.projetCode ? `${demande.projetCode} — ` : ''}{demande.projetNom}</strong>
            </p>
          )}

          <label>
            Titre de la tâche <span className="req">*</span>
            <input name="titre" value={form.titre} onChange={handleChange} placeholder="Ex : Ajouter un module de facturation" />
          </label>

          <div className="dem-modal-row">
            <label>
              Échéance
              <input type="date" name="dateEcheance" value={form.dateEcheance} onChange={handleChange} />
            </label>
            <label>
              Priorité
              <select name="priorite" value={form.priorite} onChange={handleChange}>
                <option value="BASSE">Basse</option>
                <option value="NORMALE">Normale</option>
                <option value="HAUTE">Haute</option>
              </select>
            </label>
          </div>

          <label>
            Description
            <textarea name="description" value={form.description} onChange={handleChange} rows={3} placeholder="Détail de la demande d'évolution…" />
          </label>

          <div className="dem-modal-footer">
            <button type="button" className="dem-btn-secondary" onClick={onClose} disabled={submitting}>
              Annuler
            </button>
            <button type="submit" className="dem-btn-confirm" disabled={submitting}>
              {submitting ? 'Conversion…' : 'Créer la tâche'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Page principale ──────────────────────────────────────────── */
export default function DemandesPage({ user }) {
  const isManager = (user?.profil || '').toUpperCase() === 'MANAGER';
  const isAdmin = (user?.profil || '').toUpperCase() === 'ADMIN';
  const [demandes, setDemandes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('toutes');
  const [updatingId, setUpdatingId] = useState(null);
  const [managers, setManagers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');

  // Modals
  const [reunionModal, setReunionModal] = useState(null); // { id, titre }
  const [refusModal, setRefusModal] = useState(null);     // { id }
  const [conversionModal, setConversionModal] = useState(null); // { demande }
  const [conversionTacheModal, setConversionTacheModal] = useState(null); // { demande }

  const fetchDemandes = useCallback(async () => {
    try {
      setLoading(true);
      const params = selectedProjectId ? { projectId: selectedProjectId } : undefined;
      const res = await api.get('/demandes', { params });
      setDemandes(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement demandes:', err);
      setDemandes([]);
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    fetchDemandes();
  }, [fetchDemandes]);

  useEffect(() => {
    api.get('/projects/managers')
      .then((res) => setManagers(Array.isArray(res.data) ? res.data : []))
      .catch(() => setManagers([]));
  }, []);

  // Liste des projets pour le filtre « Sélectionner un projet » (admin uniquement).
  useEffect(() => {
    if (!isAdmin) return;
    api.get('/projects')
      .then((res) => setProjects(Array.isArray(res.data) ? res.data : []))
      .catch(() => setProjects([]));
  }, [isAdmin]);

  const filtered = useMemo(() => {
    if (filter === 'toutes') return demandes;
    return demandes.filter((d) => (d.statut || '').toUpperCase() === filter);
  }, [demandes, filter]);

  const pendingCount = demandes.filter((d) => (d.statut || '').toUpperCase() === 'EN_ATTENTE').length;
  const acceptedCount = demandes.filter((d) => (d.statut || '').toUpperCase() === 'ACCEPTEE').length;
  const reunionCount = demandes.filter((d) => {
    const s = (d.statut || '').toUpperCase();
    return s === 'REUNION_FIXEE' || s === 'REUNION_PLANIFIEE';
  }).length;
  const convertedCount = demandes.filter((d) => (d.statut || '').toUpperCase() === 'CONVERTIE_EN_PROJET').length;
  const convertedTacheCount = demandes.filter((d) => (d.statut || '').toUpperCase() === 'CONVERTIE_EN_TACHE').length;
  const refusedCount = demandes.filter((d) => (d.statut || '').toUpperCase() === 'REFUSEE').length;

  const handleAccepter = async (id) => {
    try {
      setUpdatingId(id);
      const res = await api.patch(`/demandes/${id}/statut`, { statut: 'ACCEPTEE' });
      setDemandes((prev) => prev.map((d) => (d.id === id ? res.data : d)));
    } catch (err) {
      alert(err.response?.data?.error || "Impossible d'accepter la demande.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleReunionSuccess = (updated) => {
    setDemandes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setReunionModal(null);
  };

  const handleRefusSuccess = (updated) => {
    setDemandes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setRefusModal(null);
  };

  const handleConversionSuccess = (updated) => {
    setDemandes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setConversionModal(null);
  };

  const handleConversionTacheSuccess = (updated) => {
    setDemandes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setConversionTacheModal(null);
  };

  return (
    <div className="dem-page">
      <div className="dem-header">
        <div>
          <div className="dem-kicker">{isManager ? 'ESPACE MANAGER' : 'ESPACE ADMIN'}</div>
          <h1>{isManager ? "Demandes d'évolution" : 'Demandes clients'}</h1>
          <p>
            {isManager
              ? "Les demandes d'évolution déposées sur vos projets apparaissent ici."
              : "Les demandes d'accompagnement envoyées depuis l'espace client apparaissent ici."}
          </p>
        </div>
      </div>

      {isAdmin && (
        <div className="dem-project-filter">
          <label htmlFor="dem-project-select">Sélectionner un projet</label>
          <select
            id="dem-project-select"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
          >
            <option value="">Demandes de nouveau projet</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code ? `${p.code} — ` : ''}{p.nom}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="dem-filters">
        <button type="button" className={filter === 'toutes' ? 'active' : ''} onClick={() => setFilter('toutes')}>
          Toutes ({demandes.length})
        </button>
        <button type="button" className={filter === 'EN_ATTENTE' ? 'active' : ''} onClick={() => setFilter('EN_ATTENTE')}>
          En attente ({pendingCount})
        </button>
        <button type="button" className={filter === 'ACCEPTEE' ? 'active' : ''} onClick={() => setFilter('ACCEPTEE')}>
          Acceptées ({acceptedCount})
        </button>
        <button type="button" className={filter === 'REUNION_PLANIFIEE' ? 'active' : ''} onClick={() => setFilter('REUNION_PLANIFIEE')}>
          Réunion fixée ({reunionCount})
        </button>
        <button type="button" className={filter === 'REFUSEE' ? 'active' : ''} onClick={() => setFilter('REFUSEE')}>
          Refusées ({refusedCount})
        </button>
        {!isManager && (
          <button type="button" className={filter === 'CONVERTIE_EN_PROJET' ? 'active' : ''} onClick={() => setFilter('CONVERTIE_EN_PROJET')}>
            Converties en projet ({convertedCount})
          </button>
        )}
        <button type="button" className={filter === 'CONVERTIE_EN_TACHE' ? 'active' : ''} onClick={() => setFilter('CONVERTIE_EN_TACHE')}>
          Converties en tâche ({convertedTacheCount})
        </button>
      </div>

      {loading ? (
        <div className="dem-empty">Chargement des demandes...</div>
      ) : filtered.length === 0 ? (
        <div className="dem-empty">
          <Icon name="send" size={28} />
          <h3>Aucune demande</h3>
          <p>Dès qu'un client transmet une demande, elle sera listée ici.</p>
        </div>
      ) : (
        <div className="dem-list">
          {filtered.map((d) => {
            const st = statusMeta(d.statut);
            const statutUp = (d.statut || '').toUpperCase();
            const type = (d.type || 'NOUVEAU_PROJET').toUpperCase();
            const isPending = statutUp === 'EN_ATTENTE';
            const hasReunion = d.reunionId != null;
            const isRefused = statutUp === 'REFUSEE';
            const isConverted = d.projetCreeId != null;
            const isConvertedTache = statutUp === 'CONVERTIE_EN_TACHE';
            // Le manager ne traite que les demandes d'évolution ; le nouveau projet est réservé à l'admin.
            const canAct = !isManager || type === 'EVOLUTION';
            const canConvert = !isManager && type === 'NOUVEAU_PROJET' && statutUp === 'ACCEPTEE' && !isConverted;
            const canConvertTache = type === 'EVOLUTION' && statutUp === 'ACCEPTEE' && !isConvertedTache;
            return (
              <article key={d.id} className="dem-card">
                <div className="dem-card-main">
                  <div className="dem-card-top">
                    <h3>{d.titre}</h3>
                    <span className={`dem-type ${type === 'EVOLUTION' ? 'evolution' : 'nouveau'}`}>{typeMeta(type)}</span>
                    <span className={`dem-status ${st.cls}`}>{st.label}</span>
                  </div>
                  {type === 'NOUVEAU_PROJET' && (
                    <p className="dem-besoin">{BESOIN_LABELS[d.besoin] || d.besoin || 'Accompagnement'}</p>
                  )}
                  {d.description && <p className="dem-desc">{d.description}</p>}
                  <div className="dem-meta">
                    <span>{d.clientNom || 'Client'}</span>
                    {d.clientEntreprise && <span>· {d.clientEntreprise}</span>}
                    {d.clientEmail && <span>· {d.clientEmail}</span>}
                    {d.createdAt && (
                      <span>· {new Date(d.createdAt).toLocaleDateString('fr-FR')}</span>
                    )}
                    {d.echeanceSouhaitee && <span>· Échéance {d.echeanceSouhaitee}</span>}
                  </div>

                  {/* Projet concerné — demandes d'évolution */}
                  {type === 'EVOLUTION' && (d.projetNom || d.projetCode) && (
                    <div className="dem-convert-info">
                      <Icon name="folder" size={14} />
                      <span className="dem-convert-label">Projet concerné :</span>
                      <strong>{d.projetCode ? `${d.projetCode} — ` : ''}{d.projetNom}</strong>
                    </div>
                  )}

                  {/* Réunion fixée — afficher les infos */}
                  {hasReunion && (
                    <div className="dem-reunion-info">
                      <Icon name="calendar" size={14} />
                      <span className="dem-reunion-label">Réunion fixée :</span>
                      <strong>{d.reunionTitre}</strong>
                      <span>· {fmtDt(d.reunionDateDebut)}</span>
                      {d.reunionLien && (
                        <a href={d.reunionLien} target="_blank" rel="noreferrer" className="dem-reunion-link">
                          Rejoindre →
                        </a>
                      )}
                    </div>
                  )}

                  {/* Projet créé — demandes converties */}
                  {isConverted && (
                    <div className="dem-convert-info">
                      <Icon name="folder" size={14} />
                      <span className="dem-convert-label">Projet créé :</span>
                      <strong>{d.projetCreeCode ? `${d.projetCreeCode} — ` : ''}{d.projetCreeNom}</strong>
                    </div>
                  )}

                  {/* Tâche créée — évolution convertie en tâche */}
                  {isConvertedTache && (
                    <div className="dem-convert-info">
                      <Icon name="checkCircle" size={14} />
                      <span className="dem-convert-label">Tâche créée :</span>
                      <strong>{d.tacheCreeeTitre || 'Tâche du projet'}</strong>
                    </div>
                  )}

                  {/* Motif de refus */}
                  {isRefused && d.commentaire && (
                    <div className="dem-refus-info">
                      <Icon name="xCircle" size={14} />
                      <span className="dem-refus-label">Motif :</span>
                      <span>{d.commentaire}</span>
                    </div>
                  )}
                </div>

                {isPending && canAct && (
                  <div className="dem-actions">
                    <button
                      type="button"
                      className="dem-btn-accept"
                      disabled={updatingId === d.id}
                      onClick={() => handleAccepter(d.id)}
                    >
                      <Icon name="check" size={13} />
                      Accepter
                    </button>
                    <button
                      type="button"
                      className="dem-btn-reunion"
                      disabled={updatingId === d.id}
                      onClick={() => setReunionModal({ id: d.id, titre: d.titre })}
                    >
                      <Icon name="calendar" size={13} />
                      Fixer une réunion
                    </button>
                    <button
                      type="button"
                      className="dem-btn-refuse"
                      disabled={updatingId === d.id}
                      onClick={() => setRefusModal({ id: d.id })}
                    >
                      <Icon name="close" size={13} />
                      Refuser
                    </button>
                  </div>
                )}

                {canConvert && (
                  <div className="dem-actions">
                    <button
                      type="button"
                      className="dem-btn-convert"
                      disabled={updatingId === d.id}
                      onClick={() => setConversionModal({ demande: d })}
                    >
                      <Icon name="folder" size={13} />
                      Convertir en projet
                    </button>
                  </div>
                )}

                {canConvertTache && (
                  <div className="dem-actions">
                    <button
                      type="button"
                      className="dem-btn-convert"
                      disabled={updatingId === d.id}
                      onClick={() => setConversionTacheModal({ demande: d })}
                    >
                      <Icon name="check" size={13} />
                      Convertir en tâche
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {reunionModal && (
        <ReunionModal
          demandeId={reunionModal.id}
          demandeTitle={reunionModal.titre}
          onClose={() => setReunionModal(null)}
          onSuccess={handleReunionSuccess}
        />
      )}

      {refusModal && (
        <RefusModal
          demandeId={refusModal.id}
          onClose={() => setRefusModal(null)}
          onSuccess={handleRefusSuccess}
        />
      )}

      {conversionModal && (
        <ConversionModal
          demande={conversionModal.demande}
          managers={managers}
          onClose={() => setConversionModal(null)}
          onSuccess={handleConversionSuccess}
        />
      )}

      {conversionTacheModal && (
        <ConversionTacheModal
          demande={conversionTacheModal.demande}
          onClose={() => setConversionTacheModal(null)}
          onSuccess={handleConversionTacheSuccess}
        />
      )}
    </div>
  );
}
