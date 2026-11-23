import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../api/axios';
import Icon from '../Icon';
import './SearchBox.css';

const CATEGORY_LABELS = { projets: 'Projets', taches: 'Tâches', demandes: 'Demandes', documents: 'Documents', messages: 'Messages', reunions: 'Réunions', clients: 'Clients', partenaires: 'Partenaires', managers: 'Managers' };
function Highlight({ text, query }) {
  const source = String(text || ''); if (!query) return source;
  const parts = source.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'));
  return parts.map((part, index) => part.toLowerCase() === query.toLowerCase() ? <mark key={index}>{part}</mark> : part);
}

export default function SearchBox({ onSelect, onQuery }) {
  const [query, setQuery] = useState(''); const [groups, setGroups] = useState({});
  const [loading, setLoading] = useState(false); const [error, setError] = useState(''); const [open, setOpen] = useState(false); const [active, setActive] = useState(0);
  const inputRef = useRef(null); const flat = useMemo(() => Object.entries(groups).flatMap(([category, rows]) => rows.map(row => ({ ...row, category }))), [groups]);
  useEffect(() => {
    const onKey = event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); inputRef.current?.focus(); setOpen(true); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    const q = query.trim(); if (q.length < 2) { setGroups({}); setLoading(false); setError(''); return undefined; }
    const controller = new AbortController(); const timer = window.setTimeout(async () => {
      setLoading(true); setError('');
      try { const response = await api.get('/recherche', { params: { q, limite: 5 }, signal: controller.signal }); setGroups(response.data?.resultats || {}); setActive(0); }
      catch (e) { if (!controller.signal.aborted) setError(e.response?.data?.error || 'La recherche est momentanément indisponible.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);
  const choose = row => { onSelect?.(row); setOpen(false); setQuery(''); onQuery?.(''); setGroups({}); inputRef.current?.blur(); };
  const keyDown = event => {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (event.key === 'ArrowDown' && flat.length) { event.preventDefault(); setActive(index => (index + 1) % flat.length); }
    if (event.key === 'ArrowUp' && flat.length) { event.preventDefault(); setActive(index => (index - 1 + flat.length) % flat.length); }
    if (event.key === 'Enter' && flat[active]) { event.preventDefault(); choose(flat[active]); }
  };
  return <div className="global-search">
    <label className="global-search-control"><Icon name="search" size={16}/><input ref={inputRef} type="search" value={query} aria-label="Recherche globale" aria-expanded={open} aria-controls="global-search-results" placeholder="Rechercher dans CBE…" onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); onQuery?.(event.target.value); setOpen(true); }} onKeyDown={keyDown}/><kbd>Ctrl K</kbd></label>
    {open && (query.trim().length >= 2 || loading) && <div id="global-search-results" className="global-search-results" role="listbox" aria-label="Résultats de recherche">
      {loading && <p className="global-search-state" role="status">Recherche en cours…</p>}{error && <p className="global-search-state is-error" role="alert">{error}</p>}
      {!loading && !error && flat.length === 0 && <p className="global-search-state">Aucun résultat pour « {query.trim()} ».</p>}
      {Object.entries(groups).map(([category, rows]) => rows.length > 0 && <section className="global-search-group" key={category}><h3>{CATEGORY_LABELS[category] || category}</h3>{rows.map(row => {
        const flatIndex = flat.findIndex(item => item.category === category && item.id === row.id && item.type === row.type);
        return <button type="button" role="option" aria-selected={active === flatIndex} className="global-search-result" key={`${row.type}-${row.id}`} onMouseEnter={() => setActive(flatIndex)} onClick={() => choose({ ...row, category })}><span><strong><Highlight text={row.libelle} query={query.trim()}/></strong><small><Highlight text={row.sousLibelle} query={query.trim()}/></small></span><Icon name="chevron" size={14}/></button>;
      })}</section>)}
    </div>}
  </div>;
}
