import { useCallback, useEffect, useRef, useState } from 'react';
import Navbar from '../../components/Navbar';
import Icon from '../../components/Icon';
import api from '../../api/axios';
import './ManagerOverview.css';
import './ManagerOverviewAnalytics.css';
import './ManagerOverviewFilters.css';

const number = (value) => new Intl.NumberFormat('fr-FR').format(Number(value) || 0);

export default function ManagerOverview({ user, onLogout, onNavigateTab, onOpenProject }) {
  const isAdmin = (user?.profil || '').toUpperCase() === 'ADMIN';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [previousAnalytics, setPreviousAnalytics] = useState(null);
  const [period, setPeriod] = useState('30');
  const [dateRange, setDateRange] = useState(() => ({ from: '', to: '' }));
  const [filters, setFilters] = useState({ clientIds: [], partnerIds: [], managerIds: [], projectStatuses: [], voletType: '' });
  const [compare, setCompare] = useState(true);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [showOverdue, setShowOverdue] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/overview');
      if (currentRequestId !== requestId.current) return;
      setData(response.data);
      const now = new Date();
      const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      const to = dateRange.to || localDate(now);
      const days = period === '7' || period === '30' || period === '90' ? Number(period) : period === 'year' ? 365 : null;
      const fromDate = new Date(`${to}T12:00:00`);
      fromDate.setDate(fromDate.getDate() - (days ? days - 1 : 0));
      const from = dateRange.from || (days ? localDate(fromDate) : `${to.slice(0,4)}-01-01`);
      const analyticsResponse = await api.get('/overview/analytics', { params: { ...filters, from, to } });
      if (currentRequestId !== requestId.current) return;
      setAnalytics(analyticsResponse.data);
      if (compare && (user?.profil || '').toUpperCase() === 'ADMIN') {
        const span = Math.max(1, Math.round((new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 86400000) + 1);
        const previousToDate = new Date(`${from}T12:00:00`); previousToDate.setDate(previousToDate.getDate()-1);
        const previousTo = localDate(previousToDate);
        const previousFromDate = new Date(`${previousTo}T12:00:00`); previousFromDate.setDate(previousFromDate.getDate()-(span-1));
        const previousFrom = localDate(previousFromDate);
        const previousResponse = await api.get('/overview/analytics', { params: { ...filters, from: previousFrom, to: previousTo } });
        if (currentRequestId !== requestId.current) return;
        setPreviousAnalytics(previousResponse.data);
      } else setPreviousAnalytics(null);
      setUpdatedAt(new Date());
    } catch (e) {
      if (currentRequestId === requestId.current) setError(e.response?.data?.error || 'La vue d’ensemble est momentanément indisponible.');
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [dateRange, filters, period, compare, user?.profil]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(0); }, [filters, period, dateRange]);

  const cards = isAdmin ? [
    { label: 'Projets actifs', value: analytics?.activeProjects, hint: `${number(analytics?.projectCount)} projets filtrés · état actuel`, icon: 'folder', color: 'blue' },
    { label: 'Volets actifs', value: analytics?.activeVolets, hint: 'État actuel dans les projets filtrés', icon: 'workflow', color: 'violet' },
    { label: 'Tâches en retard', value: analytics?.overdueTasks, hint: `À la date du jour · taux : ${analytics?.overdueRate == null ? '—' : `${analytics.overdueRate} %`}`, icon: 'clock', color: 'cyan', action: () => setShowOverdue(true) },
    { label: 'Fin prévue passée', value: analytics?.meetingsHeld, previous: previousAnalytics?.meetingsHeld, hint: 'Réunions non annulées dont la fin prévue est passée', icon: 'calendar', color: 'green' },
    { label: 'Réunions annulées', value: analytics?.meetingsCancelled, previous: previousAnalytics?.meetingsCancelled, inverse: true, hint: `Taux parmi les réunions terminées ou annulées : ${analytics?.meetingCancellationRate == null ? '—' : `${analytics.meetingCancellationRate} %`}`, icon: 'xCircle', color: 'cyan' },
  ] : [
    { label: 'Mes projets actifs', value: analytics?.activeProjects, hint: `${number(analytics?.projectCount)} projet(s) dans mon périmètre`, icon: 'folder', color: 'blue' },
    { label: 'Tâches ouvertes sur mes projets', value: analytics?.openTasks, hint: 'Tâches non terminées dans mes projets affectés', icon: 'checkCircle', color: 'violet' },
    { label: 'Tâches en retard sur mes projets', value: analytics?.overdueTasks, hint: 'Échéance dépassée à la date du jour', icon: 'clock', color: 'cyan', action: () => setShowOverdue(true) },
    { label: 'Réunions à venir', value: data?.nbReunionsAVenir, hint: 'Dans mes projets affectés', icon: 'calendar', color: 'green' },
  ];

  const openProject = (projectId) => { if (onOpenProject) onOpenProject(projectId); else onNavigateTab?.('projets'); };
  const visibleProjects = (analytics?.projects || []).filter(project => !query || `${project.name} ${project.client} ${project.status}`.toLowerCase().includes(query.toLowerCase()));
  const visibleOpenTasks = [...(analytics?.openTaskDetails || [])].sort((a,b) => !a.due ? 1 : !b.due ? -1 : a.due.localeCompare(b.due));
  const maxActivity = Math.max(1, ...(analytics?.activity || []).map(day => day.messages + day.documents + day.tasksCreated + day.meetings));
  const exportCsv = async () => {
    await auditExport('CSV projets');
    const rows = [['Projet','Client','Managers','Partenaires','Statut actuel','Tâches terminées','Total tâches','Tâches en retard à date','Dernier message/document ou mise à jour projet'], ...visibleProjects.map(p=>[p.name,p.client,p.managers.join('; '),p.partners.join('; '),p.status,p.tasksDone,p.tasksTotal,p.overdue,p.lastActivity])];
    exportRows('vue-ensemble-projets.csv', rows);
  };
  const auditExport = async (format) => {
    try { await api.post('/overview/export-audit', { format, filters: JSON.stringify({period, dateRange, filters}) }); }
    catch { /* L’export reste disponible même si le journal d’audit est momentanément inaccessible. */ }
  };
  const exportRows = (name, rows) => {
    const csv=rows.map(row=>row.map(value=>`"${String(value??'').replaceAll('"','""')}"`).join(',')).join('\r\n');
    const link=document.createElement('a');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));link.href=url;link.download=name;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const exportDataset = async (kind) => {
    await auditExport(`CSV ${kind}`);
    const datasets={
      activité:[['Date','Tâches créées','Messages','Documents','Réunions'],...(analytics?.activity||[]).map(d=>[d.date,d.tasksCreated,d.messages,d.documents,d.meetings])],
      charge:[['Manager','Projets assignés'],...(analytics?.managerWorkload||[]).map(m=>[m.manager,m.projects])],
      réunions:[['Format','Nombre'],['En ligne',analytics?.meetingFormats?.online||0],['Présentiel',analytics?.meetingFormats?.inPerson||0]],
      statuts:[['Statut','Nombre'],...Object.entries(analytics?.projectStatus||{})],
      clients:[['Client','Projets'],...Object.entries(analytics?.projectsByClient||{})],
      retards:[['Tâche','Projet','Volet','Responsable','Échéance','Jours de retard'],...(analytics?.overdueTaskDetails||[]).map(t=>[t.title,t.project,t.volet,t.owner,t.due,t.daysLate])],
    };
    exportRows(`${kind}.csv`,datasets[kind]||[]);
  };

  return (
    <div className="overview-page-container">
      <Navbar currentTitle={isAdmin ? 'Vue d’ensemble' : 'Mon espace manager'} user={user} onLogout={onLogout} onNavigateTab={onNavigateTab} />
      <main className="overview-main">
        <header className="overview-heading">
          <div><span className="overview-eyebrow">{isAdmin ? 'PILOTAGE ENTREPRISE' : 'VOTRE ACTIVITÉ'}</span><h1>{isAdmin ? 'Vue d’ensemble' : 'Mon espace manager'}</h1>
            <p>{isAdmin ? 'Suivez les projets, les interlocuteurs et les prochaines échéances.' : 'Suivez vos projets affectés, les tâches à surveiller et vos réunions.'}</p></div>
          <button type="button" className="overview-refresh" onClick={load} disabled={loading}><Icon name="refresh" size={16} />{loading ? 'Actualisation…' : 'Actualiser'}</button>
        </header>
        {updatedAt && <p className="overview-updated">Données actualisées le {updatedAt.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>}
        {isAdmin && <section className="overview-filters">
          <label>Période<select value={period} onChange={e=>setPeriod(e.target.value)}><option value="7">7 jours</option><option value="30">30 jours</option><option value="90">90 jours</option><option value="year">Cette année</option><option value="custom">Personnalisée</option></select></label>
          {period === 'custom' && <><label>Du<input type="date" value={dateRange.from} onChange={e=>setDateRange(r=>({...r,from:e.target.value}))}/></label><label>Au<input type="date" value={dateRange.to} onChange={e=>setDateRange(r=>({...r,to:e.target.value}))}/></label></>}
          {isAdmin && <><label>Type volet<select value={filters.voletType} onChange={e=>setFilters(f=>({...f,voletType:e.target.value}))}><option value="">Les deux</option><option value="CLIENT">Client</option><option value="PARTENAIRE">Partenaire</option></select></label>
          <label>Client<select multiple size="1" value={filters.clientIds.map(String)} onChange={e=>setFilters(f=>({...f,clientIds:[...e.target.selectedOptions].map(o=>Number(o.value))}))}>{(analytics?.filters?.clients||[]).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Partenaire<select multiple size="1" value={filters.partnerIds.map(String)} onChange={e=>setFilters(f=>({...f,partnerIds:[...e.target.selectedOptions].map(o=>Number(o.value))}))}>{(analytics?.filters?.partners||[]).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Manager<select multiple size="1" value={filters.managerIds.map(String)} onChange={e=>setFilters(f=>({...f,managerIds:[...e.target.selectedOptions].map(o=>Number(o.value))}))}>{(analytics?.filters?.managers||[]).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Statut<select value={filters.projectStatuses[0]||''} onChange={e=>setFilters(f=>({...f,projectStatuses:e.target.value?[e.target.value]:[]}))}><option value="">Tous les statuts</option><option value="ACTIF">Actif</option><option value="EN_PAUSE">En pause</option><option value="ARCHIVE">Clôturé</option></select></label>
          <label className="overview-compare"><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/>Comparer avec la période précédente</label></>}
          <button type="button" onClick={()=>{setFilters({clientIds:[],partnerIds:[],managerIds:[],projectStatuses:[],voletType:''});setPeriod('30');setDateRange({from:'',to:''});}}>Réinitialiser</button>
        </section>}
        {isAdmin && <div className="overview-active-chips">{[['clientIds','Client'],['partnerIds','Partenaire'],['managerIds','Manager'],['projectStatuses','Statut']].flatMap(([key,label])=>filters[key].map(value=><button type="button" key={`${key}-${value}`} onClick={()=>setFilters(f=>({...f,[key]:f[key].filter(v=>v!==value)}))}>{label} : {analytics?.filters?.[key.replace('Ids','s')]?.find(item=>String(item.id)===String(value))?.name||value} ×</button>))}{filters.voletType&&<button type="button" onClick={()=>setFilters(f=>({...f,voletType:''}))}>Volet : {filters.voletType} ×</button>}</div>}
        {error && <div className="overview-error" role="alert"><span>{error}</span><button type="button" onClick={load}>Réessayer</button></div>}

        {!error && !loading && data && data.nbProjets === 0 ? (
          <section className="overview-welcome"><div className="overview-empty-icon"><Icon name="folder" size={25} /></div>
            <h2>{isAdmin ? 'Votre espace de pilotage est prêt' : 'Aucun projet ne vous est affecté'}</h2><p>{isAdmin ? 'Créez un projet pour commencer à suivre votre activité.' : 'Les projets qui vous seront confiés apparaîtront ici.'}</p>
            {isAdmin && <button type="button" onClick={() => onNavigateTab?.('projets')}>Accéder aux projets</button>}
          </section>
        ) : <>
          <section className="overview-kpis" aria-label="Indicateurs de synthèse">
            {cards.map((card) => <article className={`overview-kpi ${card.action?'clickable':''}`} key={card.label} onClick={card.action} role={card.action?'button':undefined} tabIndex={card.action?0:undefined} onKeyDown={card.action?(e=>{if(e.key==='Enter'||e.key===' ')card.action();}):undefined}>
              <span className={`overview-kpi-icon ${card.color}`}><Icon name={card.icon} size={19} /></span>
              <div><span className="overview-kpi-label">{card.label}</span><strong>{loading ? '—' : (typeof card.value === 'string' ? card.value : number(card.value))}</strong>{compare && card.previous != null && card.value != null && ['Fin prévue passée','Réunions annulées'].includes(card.label) && (()=>{const current=Number.parseFloat(card.value);const previous=Number(card.previous);if(!Number.isFinite(current)||!Number.isFinite(previous))return null;const rise=current>=previous;const good=card.inverse?!rise:rise;const percent=previous===0?'—':`${Math.round(Math.abs((current-previous)/previous)*100)} %`;return <small className={`overview-kpi-delta ${good?'positive':'negative'}`}>{rise?'↑':'↓'} {percent} vs période précédente</small>})()}<small>{card.hint}</small></div>
            </article>)}
            {isAdmin && data?.nbManagers != null && <article className="overview-kpi"><span className="overview-kpi-icon violet"><Icon name="manager" size={19} /></span><div><span className="overview-kpi-label">Managers</span><strong>{number(data.nbManagers)}</strong><small>{number(data.nbInvitationsEnAttente)} invitation(s) à activer</small></div></article>}
          </section>

          {isAdmin && <><section className="overview-chart-grid">
            <article className="overview-panel"><header><div><h2>Évolution de l’activité</h2><p>Créations et réunions planifiées par jour sur la période sélectionnée.</p></div><button type="button" onClick={()=>exportDataset('activité')}>Exporter CSV</button></header><div className="overview-chart" role="img" aria-label="Activité quotidienne"><div className="overview-chart-bars">{(analytics?.activity||[]).map(day=><div className="overview-bar-group" key={day.date} title={`${day.date}: ${day.tasksCreated} tâches créées, ${day.messages} messages, ${day.documents} documents, ${day.meetings} réunions planifiées`}><i style={{height:day.tasksCreated?`${Math.max(3,day.tasksCreated/maxActivity*100)}%`:'0%'}}/><i style={{height:day.messages?`${Math.max(3,day.messages/maxActivity*100)}%`:'0%'}}/><i style={{height:day.documents?`${Math.max(3,day.documents/maxActivity*100)}%`:'0%'}}/><i style={{height:day.meetings?`${Math.max(3,day.meetings/maxActivity*100)}%`:'0%'}}/><small>{day.date.slice(8)}</small></div>)}</div></div><div className="overview-legend"><span>Tâches créées</span><span>Messages</span><span>Documents</span><span>Réunions planifiées</span></div></article>
            <article className="overview-panel"><header><div><h2>Projets par statut</h2><p>Répartition actuelle des projets filtrés.</p></div><button type="button" onClick={()=>exportDataset('statuts')}>Exporter CSV</button></header><div className="overview-status-chart">{Object.entries(analytics?.projectStatus||{}).map(([label,value])=><div key={label}><span>{label}</span><div><i style={{width:`${Math.max(2,value/Math.max(1,analytics.projectCount)*100)}%`}}/></div><strong>{value}</strong></div>)}</div><h3 className="overview-mini-heading">Par client</h3>{Object.entries(analytics?.projectsByClient||{}).slice(0,6).map(([name,value])=><div className="overview-client-bar" key={name}><span>{name}</span><i style={{width:`${Math.max(3,value/Math.max(1,analytics.projectCount)*100)}%`}}/><b>{value}</b></div>)}<button type="button" className="overview-client-export" onClick={()=>exportDataset('clients')}>Exporter le détail client en CSV</button></article>
          </section>
          <section className="overview-chart-grid overview-extra-charts">
            <article className="overview-panel"><header><div><h2>Projets par manager</h2><p>Nombre de projets actuellement affectés à chacun.</p></div><button type="button" onClick={()=>exportDataset('charge')}>Exporter CSV</button></header>{(analytics?.managerWorkload||[]).length ? <div className="overview-manager-load">{analytics.managerWorkload.map(row=><div key={row.managerId}><strong>{row.manager}</strong><span>{row.projects} projet(s) assigné(s)</span><div className="overview-load-bars"><i title="Projets affectés" style={{width:`${Math.min(100,row.projects/Math.max(1,...analytics.managerWorkload.map(x=>x.projects))*100)}%`}}/></div></div>)}</div>:<div className="overview-loading">Aucune affectation de manager dans ce périmètre.</div>}</article>
            <article className="overview-panel"><header><div><h2>Réunions par format</h2><p>Réunions non annulées ayant leur début sur la période sélectionnée.</p></div><button type="button" onClick={()=>exportDataset('réunions')}>Exporter CSV</button></header><div className="overview-meeting-split"><div><b>{number(analytics?.meetingFormats?.online)}</b><span>En ligne</span></div><div><b>{number(analytics?.meetingFormats?.inPerson)}</b><span>Présentiel</span></div></div></article>
            <article className="overview-panel"><header><div><h2>Tâches en retard</h2><p>Échéances dépassées aujourd’hui dans les projets filtrés.</p></div><button type="button" onClick={()=>exportDataset('retards')}>Exporter CSV</button></header><button type="button" className="overview-overdue-link" onClick={()=>setShowOverdue(true)}>{number(analytics?.overdueTasks)} tâche(s) en retard · taux calculé parmi les tâches ouvertes avec échéance ({analytics?.overdueRate == null ? '—' : `${analytics.overdueRate} %`})</button></article>
          </section></>}
          {!isAdmin && <section className="overview-lower-grid overview-manager-priorities">
            <article className="overview-panel"><header><div><h2>Tâches à suivre sur mes projets</h2><p>{number(analytics?.openTasks)} tâche(s) ouverte(s), triées par échéance.</p></div></header>{visibleOpenTasks.length ? <ul className="overview-manager-task-list">{visibleOpenTasks.slice(0,8).map(task=><li key={task.id}><div><strong>{task.title}</strong><span>{task.project} · {task.volet} · Responsable : {task.owner}</span><small>{task.due ? `Échéance : ${new Date(`${task.due}T12:00:00`).toLocaleDateString('fr-FR')}` : 'Aucune échéance'} · {task.status}</small></div><button type="button" onClick={()=>openProject(task.projectId)}>Ouvrir</button></li>)}</ul> : <div className="overview-loading">Aucune tâche ouverte dans vos projets.</div>}</article>
            <article className="overview-panel"><header><div><h2>Mes prochaines réunions</h2><p>Réunions de vos projets affectés.</p></div></header>{data?.prochainesReunions?.length ? data.prochainesReunions.slice(0,5).map(meeting=><div className="overview-meeting-row" key={meeting.id}><span className="overview-meeting-date">{meeting.dateDebut ? new Date(meeting.dateDebut).toLocaleDateString('fr-FR',{day:'2-digit',month:'short'}) : '—'}</span><span><strong>{meeting.titre}</strong><small>{meeting.projetNom || 'Projet'} · {meeting.dateDebut ? new Date(meeting.dateDebut).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}) : ''}</small></span>{meeting.projetId && <button type="button" onClick={()=>openProject(meeting.projetId)}>Projet</button>}</div>) : <div className="overview-no-meetings">Aucune réunion à venir dans vos projets.</div>}</article>
          </section>}
          {isAdmin && <section className="overview-lower-grid">
            <article className="overview-panel">
              <header><div><h2>Projets récents</h2><p>Accès rapide aux derniers projets de votre périmètre.</p></div><button type="button" onClick={() => onNavigateTab?.('projets')}>Tous les projets <Icon name="arrow" size={14} /></button></header>
              {loading ? <div className="overview-loading">Chargement des projets…</div> : <div className="overview-project-list">{visibleProjects.slice(page*10,(page+1)*10).map((project) => <button key={project.id} type="button" className="overview-project-row" onClick={()=>openProject(project.id)}>
                <span className="overview-project-icon"><Icon name="folder" size={17} /></span><span className="overview-project-name"><strong>{project.name}</strong><small>{project.client} · Managers : {project.managers.join(', ')||'—'} · Partenaires : {project.partners.length}</small></span><span className={`overview-project-status ${String(project.status || '').toLowerCase()}`}>{project.status || 'Actif'}</span><Icon name="arrow" size={16} />
              </button>)}{visibleProjects.length===0&&<div className="overview-loading">Aucun projet ne correspond aux filtres.</div>}</div>}
            </article>

            <article className="overview-panel">
              <header><div><h2>À suivre</h2><p>Alertes et réunions à venir.</p></div></header>
              {loading ? <div className="overview-loading">Chargement…</div> : <>
                {data?.alertes?.length ? <ul className="overview-alerts">{data.alertes.map((alert, index) => <li key={`${alert}-${index}`}><span><Icon name="alertCircle" size={17} /></span>{alert}</li>)}</ul> : <div className="overview-clear"><Icon name="checkCircle" size={18} />Aucun point de suivi prioritaire.</div>}
                <div className="overview-meetings-heading">Prochaines réunions</div>
                {data?.prochainesReunions?.length ? data.prochainesReunions.slice(0, 4).map((meeting) => <div className="overview-meeting-row" key={meeting.id}><span className="overview-meeting-date">{meeting.dateDebut ? new Date(meeting.dateDebut).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '—'}</span><span><strong>{meeting.titre}</strong><small>{meeting.projetNom || 'Projet'} · {meeting.dateDebut ? new Date(meeting.dateDebut).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}</small></span></div>) : <div className="overview-no-meetings">Aucune réunion à venir.</div>}
              </>}
            </article>
          </section>}
          <section className="overview-panel overview-table-panel"><header><div><h2>{isAdmin ? 'Détail des projets' : 'Mes projets'}</h2><p>{visibleProjects.length} projet(s) dans mon périmètre.</p></div><div className="overview-table-actions"><input type="search" placeholder="Rechercher un projet" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/>{isAdmin && <><button type="button" onClick={exportCsv}>Exporter CSV</button><button type="button" onClick={async()=>{await auditExport('PDF');window.print();}}>Exporter PDF</button></>}</div></header><div className="overview-table-scroll"><table><thead><tr><th>Projet</th><th>Client</th>{isAdmin && <th>Managers</th>}<th>Partenaires</th><th>Statut actuel</th><th>Tâches terminées / total</th><th>Tâches en retard à date</th>{isAdmin && <th>Dernier message/document ou MAJ</th>}</tr></thead><tbody>{visibleProjects.slice(page*10,(page+1)*10).map(p=><tr key={p.id}><td><button type="button" className="overview-table-link" onClick={()=>openProject(p.id)}>{p.name}</button></td><td>{p.client}</td>{isAdmin && <td>{p.managers.join(', ')||'—'}</td>}<td>{isAdmin ? (p.partners.join(', ')||'—') : p.partners.length}</td><td>{p.status}</td><td>{p.tasksDone}/{p.tasksTotal}</td><td>{p.overdue}</td>{isAdmin && <td>{p.lastActivity==='—'?'—':new Date(p.lastActivity).toLocaleDateString('fr-FR')}</td>}</tr>)}</tbody></table></div><footer className="overview-pagination"><span>Page {page+1} / {Math.max(1,Math.ceil(visibleProjects.length/10))}</span><button disabled={page===0} onClick={()=>setPage(p=>Math.max(0,p-1))}>Précédent</button><button disabled={(page+1)*10>=visibleProjects.length} onClick={()=>setPage(p=>p+1)}>Suivant</button></footer></section>
        </>}
        {showOverdue && <div className="overview-dialog-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowOverdue(false);}}><section className="overview-dialog" role="dialog" aria-modal="true" aria-labelledby="overdue-title"><header><div><h2 id="overdue-title">Tâches en retard</h2><p>Échéances dépassées à la date du jour.</p></div><button type="button" aria-label="Fermer" onClick={()=>setShowOverdue(false)}>×</button></header><div className="overview-dialog-content">{(analytics?.overdueTaskDetails||[]).length?<><div className="overview-dialog-actions"><span>{number(analytics.overdueTaskDetails.length)} tâche(s)</span><button type="button" onClick={()=>exportDataset('retards')}>Exporter CSV</button></div><ul>{analytics.overdueTaskDetails.map(task=><li key={task.id}><div><strong>{task.title}</strong><span>{task.project} · {task.volet} · Responsable : {task.owner}</span><small>Échéance : {new Date(`${task.due}T12:00:00`).toLocaleDateString('fr-FR')} · {task.daysLate} jour(s) de retard</small></div><button type="button" onClick={()=>{setShowOverdue(false);openProject(task.projectId);}}>Ouvrir le projet</button></li>)}</ul></>:<p>Aucune tâche en retard dans ce périmètre.</p>}</div></section></div>}
      </main>
    </div>
  );
}
