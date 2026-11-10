import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import {Button,Badge,FormField,Select,EmptyState,Skeleton} from '../../components/ui';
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

function localDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
            <span className="dem-label-title">Motif de refus <span className="req">*</span></span>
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
function ConversionModal({ demande, managers, managersLoaded, partenaires, onClose, onSuccess }) {
  const [form, setForm] = useState({
    titre: demande?.titre || '',
    managerId: '',
    partenaireIds: [],
    dateDebut: localDateInputValue(),
    dateEcheance: demande?.echeanceSouhaitee || '',
    description: demande?.description || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const dateError = form.dateEcheance && form.dateDebut && form.dateEcheance < form.dateDebut;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titre.trim()) return setError('Le nom du projet est obligatoire.');
    if (!form.managerId) return setError('Un manager responsable est obligatoire.');
    if (dateError) return setError("L'échéance doit être supérieure ou égale à la date de début.");
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        titre: form.titre.trim(),
        managerId: Number(form.managerId),
        partenaireIds: form.partenaireIds.map(Number),
        dateDebut: form.dateDebut,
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
            <span className="dem-label-title">Nom du projet <span className="req">*</span></span>
            <input name="titre" value={form.titre} onChange={handleChange} placeholder="Ex : Refonte du portail client" />
          </label>

          <label>
            <span className="dem-label-title">Partenaires (optionnel)</span>
            <Select
              value=""
              disabled={partenaires.length === 0}
              onChange={(event) => {
                const id = event.target.value;
                if (id) setForm((previous) => ({
                  ...previous,
                  partenaireIds: [...previous.partenaireIds, id],
                }));
              }}
            >
              <option value="">Ajouter un partenaire</option>
              {partenaires.filter((partner) => !form.partenaireIds.includes(String(partner.id))).map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {`${partner.prenom || ''} ${partner.nom || ''}`.trim()} — {partner.email}
                </option>
              ))}
            </Select>
            {partenaires.length === 0
              ? <span className="dem-modal-help">Aucun partenaire disponible</span>
              : <div className="dem-partner-chips">
                  {form.partenaireIds.map((id) => {
                    const partner = partenaires.find((item) => String(item.id) === String(id));
                    if (!partner) return null;
                    const name = `${partner.prenom || ''} ${partner.nom || ''}`.trim();
                    return <span className="dem-partner-chip" key={id} title={`${name} — ${partner.email}`}>
                      <span className="dem-partner-chip-text"><strong>{name}</strong><span>{partner.email}</span></span>
                      <button type="button" aria-label={`Retirer ${name}`} onClick={() => setForm((previous) => ({ ...previous, partenaireIds: previous.partenaireIds.filter((value) => String(value) !== String(id)) }))}>×</button>
                    </span>;
                  })}
                </div>}
          </label>

          <label>
            <span className="dem-label-title">Manager responsable <span className="req">*</span></span>
            <Select name="managerId" value={form.managerId} onChange={handleChange} required disabled={!managersLoaded || managers.length === 0}>
              <option value="" disabled>Sélectionner un manager</option>
              {managers.map((m) => (
                <option key={m.id} value={m.id}>{m.nom}{m.email ? ` — ${m.email}` : ''}</option>
              ))}
            </Select>
            {managersLoaded && managers.length === 0 && <span className="dem-modal-help">Aucun manager disponible</span>}
          </label>

          <div className="dem-modal-row">
            <label>
              Date de début
              <input type="date" name="dateDebut" value={form.dateDebut} onChange={handleChange} required />
            </label>
            <label>
              Échéance
              <input type="date" name="dateEcheance" value={form.dateEcheance} min={form.dateDebut} onChange={handleChange} />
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
            <button type="submit" className="dem-btn-confirm" disabled={submitting || !managersLoaded || managers.length === 0 || dateError}>
              {submitting ? 'Conversion…' : 'Créer le projet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Page principale ──────────────────────────────────────────── */
export default function DemandesPage({ user, onPlanifierReunion }) {
  const isManager = (user?.profil || '').toUpperCase() === 'MANAGER';
  const isAdmin = (user?.profil || '').toUpperCase() === 'ADMIN';
  const [demandes, setDemandes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('toutes');
  const [updatingId, setUpdatingId] = useState(null);
  const [managers, setManagers] = useState([]);
  const [partenaires, setPartenaires] = useState([]);
  const [managersLoaded, setManagersLoaded] = useState(false);
  const [projects, setProjects] = useState([]);
  const [typeFilter, setTypeFilter] = useState(isManager ? 'EVOLUTION' : 'NOUVEAU_PROJET');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [search,setSearch]=useState('');
  const [clientFilter,setClientFilter]=useState('');
  const [dateFrom,setDateFrom]=useState('');
  const [dateTo,setDateTo]=useState('');
  const [sort,setSort]=useState('RECENT');

  // Modals
  const [refusModal, setRefusModal] = useState(null);     // { id }
  const [conversionModal, setConversionModal] = useState(null); // { demande }

  const fetchDemandes = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const res = await api.get('/demandes/filtrer', { params: { type: typeFilter } });
      setDemandes(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement demandes:', err);
      setLoadError(err.response?.data?.error || 'Les demandes ne peuvent pas être chargées pour le moment.');
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    fetchDemandes();
  }, [fetchDemandes]);

  useEffect(() => {
    api.get('/projects/managers')
      .then((res) => setManagers(Array.isArray(res.data) ? res.data : []))
      .catch(() => setManagers([]))
      .finally(() => setManagersLoaded(true));
  }, []);

  useEffect(() => {
    api.get('/partners', { params: { actif: true } })
      .then((res) => setPartenaires(Array.isArray(res.data) ? res.data.filter((partner) => partner.actif) : []))
      .catch(() => setPartenaires([]));
  }, []);

  // L'API limite déjà les projets à ceux accessibles à l'utilisateur.
  useEffect(() => {
    api.get('/projects')
      .then((res) => setProjects(Array.isArray(res.data) ? res.data : []))
      .catch(() => setProjects([]));
  }, []);

  const typeFilteredDemandes = useMemo(() => demandes.filter((d) => {
    const type = (d.type || 'NOUVEAU_PROJET').toUpperCase();
    if (typeFilter !== 'TOUS' && type !== typeFilter) return false;
    if (typeFilter === 'EVOLUTION' && selectedProjectId && String(d.projetId) !== String(selectedProjectId)) return false;
    return true;
  }), [demandes, typeFilter, selectedProjectId]);
  const advancedFilterCount = Number(Boolean(search.trim())) + Number(Boolean(clientFilter))
    + Number(Boolean(dateFrom)) + Number(Boolean(dateTo)) + Number(sort !== 'RECENT');
  const hasActiveFilters = filter !== 'toutes' || advancedFilterCount > 0 || Boolean(selectedProjectId);
  const filtered = useMemo(() => {
    const q=search.trim().toLowerCase();
    const rows=typeFilteredDemandes.filter(d=>{
      const status=(d.statut||'').toUpperCase();
      const statusMatches=filter==='toutes'||(filter==='REUNION_PLANIFIEE'?['REUNION_FIXEE','REUNION_PLANIFIEE'].includes(status):status===filter);
      const createdDate=String(d.createdAt||'').slice(0,10);
      return (!q||[d.titre,d.description,d.clientNom,d.clientEmail,d.clientEntreprise].some(v=>(v||'').toLowerCase().includes(q)))
        &&(!clientFilter||String(d.clientId)===clientFilter)
        &&(!dateFrom||createdDate>=dateFrom)&&(!dateTo||createdDate<=dateTo)&&statusMatches;
    });
    return rows.sort((a,b)=>sort==='NOM'?String(a.titre||'').localeCompare(String(b.titre||''),'fr'):sort==='ANCIEN'?new Date(a.createdAt||0)-new Date(b.createdAt||0):new Date(b.createdAt||0)-new Date(a.createdAt||0));
  }, [typeFilteredDemandes, filter, search, clientFilter, dateFrom, dateTo, sort]);

  const resetFilters = () => {
    setFilter('toutes'); setSearch(''); setClientFilter(''); setDateFrom(''); setDateTo('');
    setSort('RECENT'); setSelectedProjectId('');
  };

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

  const downloadPiece = async (demande, piece) => {
    try {
      const response = await api.get(`/demandes/${demande.id}/pieces-jointes/${piece.id}/telechargement`, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a'); link.href = url; link.download = piece.nom || 'piece-jointe'; link.click();
      URL.revokeObjectURL(url);
    } catch (error) { alert(error.response?.data?.error || 'Téléchargement impossible.'); }
  };

  const handleRefusSuccess = (updated) => {
    setDemandes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setRefusModal(null);
  };

  const handleConversionSuccess = (updated) => {
    setDemandes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setConversionModal(null);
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

      <div className="dem-project-filter ui-toolbar">
        <div className="dem-type-segment" role="group" aria-label="Filtrer par type">
          {[['TOUS','Tous'],['NOUVEAU_PROJET','Nouveaux projets'],['EVOLUTION','Évolutions']].map(([id,label])=><Button key={id} type="button" size="sm" variant={typeFilter===id?'primary':'secondary'} aria-pressed={typeFilter===id} onClick={()=>{setTypeFilter(id);setSelectedProjectId('')}}>{label}</Button>)}
        </div>
        {typeFilter === 'EVOLUTION' && (
          <>
            <label htmlFor="dem-project-select">Projet</label>
            <Select id="dem-project-select" value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)}>
              <option value="">Tous les projets</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code ? `${p.code} — ` : ''}{p.nom}</option>)}
            </Select>
          </>
        )}
      </div>

      <div className="dem-filter-toolbar">
        <FormField label="Rechercher"><input className="ui-field-control" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Titre, description ou client" aria-label="Rechercher une demande"/></FormField>
        <details className="dem-filter-menu">
          <summary><Icon name="filter" size={15}/> Filtres {advancedFilterCount > 0 && <span className="dem-filter-count">{advancedFilterCount}</span>}</summary>
          <div className="dem-filter-panel">
            <FormField label="Client"><Select value={clientFilter} onChange={e=>setClientFilter(e.target.value)}><option value="">Tous les clients</option>{[...new Map(demandes.map(d=>[String(d.clientId),{id:d.clientId,nom:d.clientNom||d.clientEmail||'Client'}])).values()].map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</Select></FormField>
            <div className="dem-date-range">
              <FormField label="Créée à partir du"><input className="ui-field-control" type="date" value={dateFrom} max={dateTo||undefined} onChange={e=>setDateFrom(e.target.value)}/></FormField>
              <FormField label="Jusqu'au"><input className="ui-field-control" type="date" value={dateTo} min={dateFrom||undefined} onChange={e=>setDateTo(e.target.value)}/></FormField>
            </div>
            <FormField label="Trier par"><Select value={sort} onChange={e=>setSort(e.target.value)}><option value="RECENT">Plus récente</option><option value="ANCIEN">Plus ancienne</option><option value="NOM">Titre A–Z</option></Select></FormField>
            {advancedFilterCount > 0 && <Button type="button" size="sm" variant="ghost" onClick={()=>{setSearch('');setClientFilter('');setDateFrom('');setDateTo('');setSort('RECENT')}}>Effacer ces filtres</Button>}
          </div>
        </details>
        <span className="dem-results-count" aria-live="polite"><strong>{filtered.length}</strong> {filtered.length===1?'demande':'demandes'}</span>
        {hasActiveFilters && <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>Tout effacer</Button>}
      </div>

      <div className="dem-filters">
        <button type="button" className={filter === 'toutes' ? 'active' : ''} onClick={() => setFilter('toutes')}>
          Toutes ({typeFilteredDemandes.length})
        </button>
        <button type="button" className={filter === 'EN_ATTENTE' ? 'active' : ''} onClick={() => setFilter('EN_ATTENTE')}>
          En attente ({typeFilteredDemandes.filter((d) => (d.statut || '').toUpperCase() === 'EN_ATTENTE').length})
        </button>
        <button type="button" className={filter === 'ACCEPTEE' ? 'active' : ''} onClick={() => setFilter('ACCEPTEE')}>
          Acceptées ({typeFilteredDemandes.filter((d) => (d.statut || '').toUpperCase() === 'ACCEPTEE').length})
        </button>
        <button type="button" className={filter === 'REUNION_PLANIFIEE' ? 'active' : ''} onClick={() => setFilter('REUNION_PLANIFIEE')}>
          Réunions planifiées ({typeFilteredDemandes.filter((d) => ['REUNION_FIXEE', 'REUNION_PLANIFIEE'].includes((d.statut || '').toUpperCase())).length})
        </button>
        <button type="button" className={filter === 'REFUSEE' ? 'active' : ''} onClick={() => setFilter('REFUSEE')}>
          Refusées ({typeFilteredDemandes.filter((d) => (d.statut || '').toUpperCase() === 'REFUSEE').length})
        </button>
        {!isManager && (
          <button type="button" className={filter === 'CONVERTIE_EN_PROJET' ? 'active' : ''} onClick={() => setFilter('CONVERTIE_EN_PROJET')}>
            Converties en projet ({typeFilteredDemandes.filter((d) => (d.statut || '').toUpperCase() === 'CONVERTIE_EN_PROJET').length})
          </button>
        )}
      </div>

      {loading ? (
        <div className="dem-loading"><Skeleton count={4} card/></div>
      ) : loadError ? (
        <EmptyState title="Chargement impossible" action={<Button type="button" variant="secondary" onClick={fetchDemandes}>Réessayer</Button>}>{loadError}</EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState title={demandes.length ? 'Aucune demande correspondante' : 'Aucune demande pour le moment'} action={hasActiveFilters ? <Button type="button" variant="secondary" onClick={resetFilters}>Effacer les filtres</Button> : undefined}>{demandes.length ? 'Modifiez ou effacez les filtres pour afficher les demandes.' : 'Les nouvelles demandes apparaîtront ici.'}</EmptyState>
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
            // Le manager ne traite que les demandes d'évolution ; le nouveau projet est réservé à l'admin.
            const canAct = !isManager || type === 'EVOLUTION';
            const canConvert = !isManager && type === 'NOUVEAU_PROJET' && statutUp === 'ACCEPTEE' && !isConverted;
            return (
              <article key={d.id} className="dem-card ui-card">
                <div className="dem-card-main">
                  <div className="dem-card-top">
                    <h3>{d.titre}</h3>
                    <Badge className={`dem-type ${type === 'EVOLUTION' ? 'evolution' : 'nouveau'}`}>{typeMeta(type)}</Badge>
                    <Badge className={`dem-status ${st.cls}`}>{st.label}</Badge>
                  </div>
                  {type === 'NOUVEAU_PROJET' && (
                    <p className="dem-besoin">{BESOIN_LABELS[d.besoin] || d.besoin || 'Accompagnement'}</p>
                  )}
                  {d.description && <details className="dem-desc-details"><summary>Description</summary><p className="dem-desc">{d.description}</p></details>}
                  {Array.isArray(d.piecesJointes) && d.piecesJointes.length > 0 && (
                    <div className="dem-attachments"><strong>Pièces jointes</strong>
                      {d.piecesJointes.map((piece) => <span className="ui-file-chip" key={piece.id}><Icon name="file" size={14}/><span className="ui-file-chip-name" title={piece.nom}>{piece.nom}</span><span className="ui-file-chip-size">{Math.max(1, Math.round((piece.taille || 0) / 1024))} Ko</span><Button type="button" variant="ghost" size="sm" onClick={() => downloadPiece(d, piece)}>Télécharger</Button></span>)}
                    </div>
                  )}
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


                  {/* Motif de refus */}
                  {isRefused && d.commentaire && (
                    <div className="dem-refus-info">
                      <Icon name="xCircle" size={14} />
                      <span className="dem-refus-label">Motif :</span>
                      <span>{d.commentaire}</span>
                    </div>
                  )}
                </div>

                {(isPending && canAct || canConvert) && (
                  <div className="dem-actions">
                    {isPending && canAct && <>
                    <button
                      type="button"
                      className="dem-btn-accept ui-button ui-button--primary"
                      disabled={updatingId === d.id}
                      onClick={() => handleAccepter(d.id)}
                    >
                      <Icon name="check" size={13} />
                      Accepter
                    </button>
                    <button
                      type="button"
                      className="dem-btn-reunion ui-button ui-button--secondary"
                      disabled={updatingId === d.id}
                      onClick={() => onPlanifierReunion?.(d)}
                    >
                      <Icon name="calendar" size={13} />
                      Planifier une réunion
                    </button>
                    <button
                      type="button"
                      className="dem-btn-refuse ui-button ui-button--danger"
                      disabled={updatingId === d.id}
                      onClick={() => setRefusModal({ id: d.id })}
                    >
                      <Icon name="close" size={13} />
                      Refuser
                    </button>
                    </>}

                {canConvert &&
                    <button
                      type="button"
                      className="dem-btn-convert"
                      disabled={updatingId === d.id}
                      onClick={() => setConversionModal({ demande: d })}
                    >
                      <Icon name="folder" size={13} />
                      Convertir en projet
                    </button>
                }

                  </div>
                )}
              </article>
            );
          })}
        </div>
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
          managersLoaded={managersLoaded}
          partenaires={partenaires}
          onClose={() => setConversionModal(null)}
          onSuccess={handleConversionSuccess}
        />
      )}

    </div>
  );
}
