import { useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import { Badge, Button, EmptyState, FormField, Skeleton } from '../../components/ui';
import './HistoriquePage.css';

const DEFAULT_FILTERS = { q: '', utilisateurId: '', role: '', categorie: '', projetId: '', du: '', au: '', page: 0, tri: 'dateDesc' };
const CATEGORIES = ['CONNEXION', 'PROJET', 'TACHE', 'DOCUMENT', 'REUNION', 'DEMANDE', 'EXPORT', 'SYSTEME'];
const ROLE_OPTIONS = ['Administrateur', 'Manager', 'Collaborateur', 'Client', 'Partenaire', 'Système'];
function loadFilters() { try { return { ...DEFAULT_FILTERS, ...JSON.parse(sessionStorage.getItem('cbe.audit.filters') || '{}') }; } catch { return DEFAULT_FILTERS; } }
function dateLabel(value) { return value ? new Date(value).toLocaleString('fr-FR') : '—'; }

export default function HistoriquePage({ user, onOpenProject }) {
  const [filters, setFilters] = useState(loadFilters);
  const [rows, setRows] = useState([]); const [users, setUsers] = useState([]); const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [exporting, setExporting] = useState(false);
  useEffect(() => { sessionStorage.setItem('cbe.audit.filters', JSON.stringify(filters)); }, [filters]);
  useEffect(() => {
    let active = true; const timer = window.setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const response = await api.get('/historique', { params: { ...filters, taille: 25 } });
        if (!active) return;
        setRows(response.data?.items || []); setUsers(response.data?.utilisateurs || []); setProjects(response.data?.projets || []); setTotal(response.data?.total || 0);
      } catch (e) { if (active) setError(e.response?.data?.error || 'Impossible de charger le journal.'); }
      finally { if (active) setLoading(false); }
    }, 220);
    return () => { active = false; window.clearTimeout(timer); };
  }, [filters]);
  const setFilter = (key, value) => setFilters(current => ({ ...current, [key]: value, page: key === 'page' ? value : 0 }));
  const reset = () => setFilters(DEFAULT_FILTERS);
  const activeChips = useMemo(() => Object.entries(filters).filter(([key, value]) => key !== 'page' && key !== 'tri' && value).map(([key, value]) => {
    const labels = { q: `Recherche : ${value}`, utilisateurId: `Utilisateur : ${users.find(u => String(u.id) === String(value))?.nom || value}`, role: `Rôle : ${value}`, categorie: `Catégorie : ${value}`, projetId: `Projet : ${projects.find(p => String(p.id) === String(value))?.nom || value}`, du: `Du ${value}`, au: `Au ${value}` };
    return { key, label: labels[key] };
  }), [filters, users, projects]);
  const exportCsv = async () => {
    setExporting(true);
    try { const response = await api.get('/historique/export', { params: filters, responseType: 'blob' }); const url = URL.createObjectURL(response.data); const link = document.createElement('a'); link.href = url; link.download = 'journal-audit.csv'; link.click(); URL.revokeObjectURL(url); }
    catch { setError('Impossible de télécharger le journal CSV.'); }
    finally { setExporting(false); }
  };
  const shortcut = days => { const end = new Date(); const start = new Date(); start.setDate(start.getDate() - days); const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; setFilters(current => ({ ...current, du: fmt(start), au: fmt(end), page: 0 })); };
  return <div className="audit-page">
    <header className="audit-heading"><div><h1>Journal d’audit</h1><p>Consultez les actions enregistrées dans l’espace entreprise.</p></div><Button variant="secondary" loading={exporting} onClick={exportCsv}>Exporter CSV</Button></header>
    <div className="audit-toolbar">
      <FormField label="Recherche" htmlFor="audit-search"><input id="audit-search" className="ui-field-control" value={filters.q} placeholder="Nom, action, projet…" onChange={e => setFilter('q', e.target.value)}/></FormField>
      <FormField label="Utilisateur" htmlFor="audit-user"><select id="audit-user" className="ui-select" value={filters.utilisateurId} onChange={e => setFilter('utilisateurId', e.target.value)}><option value="">Tous</option>{users.map(item => <option key={item.id} value={item.id}>{item.nom}</option>)}</select></FormField>
      <FormField label="Rôle" htmlFor="audit-role"><select id="audit-role" className="ui-select" value={filters.role} onChange={e => setFilter('role', e.target.value)}><option value="">Tous</option>{ROLE_OPTIONS.map(role => <option key={role}>{role}</option>)}</select></FormField>
      <FormField label="Catégorie" htmlFor="audit-category"><select id="audit-category" className="ui-select" value={filters.categorie} onChange={e => setFilter('categorie', e.target.value)}><option value="">Toutes</option>{CATEGORIES.map(category => <option key={category}>{category}</option>)}</select></FormField>
      <FormField label="Projet" htmlFor="audit-project"><select id="audit-project" className="ui-select" value={filters.projetId} onChange={e => setFilter('projetId', e.target.value)}><option value="">Tous</option>{projects.map(item => <option key={item.id} value={item.id}>{item.nom}</option>)}</select></FormField>
      <details className="audit-period"><summary>Période</summary><div className="audit-period-panel"><div><Button size="sm" variant="ghost" onClick={() => shortcut(0)}>Aujourd’hui</Button><Button size="sm" variant="ghost" onClick={() => shortcut(7)}>7 jours</Button><Button size="sm" variant="ghost" onClick={() => shortcut(30)}>30 jours</Button></div><FormField label="Du" htmlFor="audit-from"><input id="audit-from" className="ui-field-control" type="date" value={filters.du} onChange={e => setFilter('du', e.target.value)}/></FormField><FormField label="Au" htmlFor="audit-to"><input id="audit-to" className="ui-field-control" type="date" value={filters.au} onChange={e => setFilter('au', e.target.value)}/></FormField></div></details>
      <Button variant="ghost" onClick={reset}>Réinitialiser</Button><span className="audit-count">{total} résultat{total === 1 ? '' : 's'}</span>
    </div>
    {activeChips.length > 0 && <div className="audit-chips" aria-label="Filtres actifs">{activeChips.map(chip => <button key={chip.key} type="button" onClick={() => setFilter(chip.key, '')}>{chip.label}<span aria-hidden="true"> ×</span></button>)}</div>}
    {error && <p className="audit-error" role="alert">{error}</p>}
    {loading ? <div className="audit-loading"><Skeleton count={5} card/></div> : rows.length === 0 ? <EmptyState title="Aucune action trouvée">Modifiez les filtres ou réinitialisez la recherche.</EmptyState> : <>
      <div className="audit-table-wrap"><table className="audit-table"><thead><tr><th><button type="button" onClick={() => setFilter('tri', filters.tri === 'dateDesc' ? 'dateAsc' : 'dateDesc')}>Date {filters.tri === 'dateDesc' ? '↓' : '↑'}</button></th><th>Utilisateur</th><th>Rôle</th><th>Catégorie</th><th>Description</th><th>Projet</th><th>Détail</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{dateLabel(row.createdAt)}</td><td><span className="audit-avatar">{(row.utilisateurNom || 'S').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span><span className="audit-user"><strong>{row.utilisateurNom || 'Système'}</strong><small>{row.utilisateurEmail || '—'}</small></span></td><td><Badge>{row.utilisateurRoleLabel || 'Système'}</Badge></td><td><Badge className={`audit-category audit-category--${(row.categorie || 'SYSTEME').toLowerCase()}`}>{row.categorie || 'SYSTEME'}</Badge></td><td>{row.description || row.resume}</td><td>{row.projetId ? <button className="audit-project-link" type="button" onClick={() => onOpenProject?.(row.projetId)}>{row.projetNom || `Projet ${row.projetId}`}</button> : '—'}</td><td><details className="audit-detail"><summary>Voir</summary><p>{row.detail || row.details || 'Aucun détail.'}</p></details></td></tr>)}</tbody></table></div>
      <div className="audit-cards">{rows.map(row => <article className="audit-card" key={row.id}><header><strong>{row.utilisateurNom || 'Système'}</strong><Badge className={`audit-category audit-category--${(row.categorie || 'SYSTEME').toLowerCase()}`}>{row.categorie}</Badge></header><p>{row.description || row.resume}</p><div>{dateLabel(row.createdAt)} · {row.utilisateurRoleLabel || 'Système'} · {row.projetNom || '—'}</div><details className="audit-detail"><summary>Détail</summary><p>{row.detail || row.details || 'Aucun détail.'}</p></details></article>)}</div>
      <nav className="audit-pagination" aria-label="Pagination du journal"><Button variant="secondary" disabled={filters.page <= 0} onClick={() => setFilter('page', filters.page - 1)}>Précédent</Button><span>Page {filters.page + 1} sur {Math.max(1, Math.ceil(total / 25))}</span><Button variant="secondary" disabled={(filters.page + 1) * 25 >= total} onClick={() => setFilter('page', filters.page + 1)}>Suivant</Button></nav>
    </>}
  </div>;
}
