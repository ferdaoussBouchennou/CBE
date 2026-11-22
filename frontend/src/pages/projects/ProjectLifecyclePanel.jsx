import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}

async function getApiError(error, fallback) {
  const data = error.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text());
      return body.error || body.message || body.detail || fallback;
    } catch { return fallback; }
  }
  return data?.error || data?.message || data?.detail || fallback;
}

export default function ProjectLifecyclePanel({ project, currentUser, onProjectClosed }) {
  const [items, setItems] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [dossier, setDossier] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [comment, setComment] = useState('');
  const [voletId, setVoletId] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const base = `/projects/${project.id}`;
  const role = (currentUser?.role || '').toUpperCase();
  const team = role === 'ENTREPRISE';

  const refresh = useCallback(async () => {
    if (!project?.id) return;
    try {
      const [deliverables, checklist] = await Promise.all([
        api.get(`${base}/deliverables`), api.get(`${base}/closure/readiness`),
      ]);
      setItems(deliverables.data || []); setReadiness(checklist.data || null);
      const res = await api.get(`${base}/closure`);
      setDossier(res.data || null);
    } catch (e) { setError(e.response?.data?.error || 'Impossible de charger le suivi des livrables.'); }
  }, [base, project?.id]);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (action, successMessage = 'Modification enregistrée.') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); await refresh(); setMessage(successMessage); }
    catch (e) { setError(e.response?.data?.error || e.response?.data?.message || e.response?.data?.detail || 'La demande a échoué. Vérifiez les informations saisies puis réessayez.'); }
    finally { setBusy(false); }
  };
  const handleCloseProject = () => {
    if (!readiness?.ready) {
      const blockers = readiness?.blockers?.map(blocker => blocker.label).filter(Boolean) || [];
      setError(blockers.length
        ? `Clôture impossible pour le moment. À traiter : ${blockers.join(' ; ')}.`
        : 'La checklist de clôture n’est pas encore chargée. Réessayez dans un instant.');
      return;
    }
    run(async () => {
      const response = await api.post(`${base}/closure`);
      setDossier(response.data || null);
      await onProjectClosed?.();
    }, 'Projet clôturé. Le dossier partagé est prêt à télécharger.');
  };
  const submitNew = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!title.trim()) nextErrors.title = 'Renseignez le titre du livrable.';
    if (!voletId) nextErrors.voletId = 'Choisissez le client ou le partenaire destinataire.';
    if (!file) nextErrors.file = 'Sélectionnez le fichier à transmettre.';
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    const data = new FormData(); data.append('file', file); data.append('voletId', voletId); data.append('titre', title); data.append('description', description); data.append('commentaire', comment);
    run(async () => { await api.post(`${base}/deliverables`, data); setTitle(''); setDescription(''); setComment(''); setFile(null); setFieldErrors({}); e.target.reset(); });
  };
  const decide = (item, decision) => {
    const commentaire = window.prompt(decision === 'ACCEPTE' ? 'Commentaire (facultatif)' : 'Précisez les corrections demandées');
    if (decision === 'CORRECTION_REQUISE' && commentaire == null) return;
    if (decision === 'CORRECTION_REQUISE' && !commentaire.trim()) { setError('Précisez les corrections à effectuer avant de renvoyer le livrable.'); return; }
    run(() => api.post(`${base}/deliverables/${item.id}/decision`, { decision, commentaire: commentaire || '' }));
  };
  const downloadDossier = async () => {
    if (!dossier) return;
    setError('');
    try {
      const response = await api.get(`${base}/closure/pdf`, { responseType: 'blob' });
      saveBlob(response.data, `dossier-cloture-${project.code || project.id}.pdf`);
    } catch (e) {
      setError(await getApiError(e, 'Impossible de télécharger le dossier PDF. Vérifiez votre connexion puis réessayez.'));
    }
  };
  const downloadHistory = (item) => saveBlob(
    new Blob([JSON.stringify({ titre: item.titre, description: item.description, statut: item.statut, versions: item.versions }, null, 2)], { type: 'application/json' }),
    `historique-livrable-${item.id}.json`,
  );
  const downloadFile = async (version) => {
    try { const response = await api.get(`/documents/${version.documentId}/download`, { responseType: 'blob' }); saveBlob(response.data, version.nomFichier); }
    catch (e) { setError(e.response?.data?.error || 'Téléchargement impossible.'); }
  };

  return <div className="prj-detail-box">
    <div className="prj-detail-box-header"><h3 className="prj-detail-box-title">Réception des livrables et clôture</h3></div>
    {error && <p role="alert" className="prj-task-status-error">{error}</p>}{message && <p role="status">{message}</p>}
    {team && <form className="prj-lifecycle-form" onSubmit={submitNew}>
      <h4>Soumettre un livrable</h4>
      <label>Titre<input value={title} aria-invalid={Boolean(fieldErrors.title)} aria-describedby={fieldErrors.title ? 'lifecycle-title-error' : undefined} onChange={e => { setTitle(e.target.value); setFieldErrors(v => ({ ...v, title: '' })); }} />{fieldErrors.title && <small id="lifecycle-title-error" role="alert">{fieldErrors.title}</small>}</label>
      <label>Volet destinataire<select value={voletId} aria-invalid={Boolean(fieldErrors.voletId)} aria-describedby={fieldErrors.voletId ? 'lifecycle-volet-error' : undefined} onChange={e => { setVoletId(e.target.value); setFieldErrors(v => ({ ...v, voletId: '' })); }}><option value="">Sélectionner</option>{(project.volets || []).filter(v => v.statut === 'ACTIF').map(v => <option key={v.id} value={v.id}>{v.type === 'CLIENT' ? 'Client' : `Partenaire — ${v.partenaireNom || ''}`}</option>)}</select>{fieldErrors.voletId && <small id="lifecycle-volet-error" role="alert">{fieldErrors.voletId}</small>}</label>
      <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} /></label>
      <label>Commentaire de remise<textarea value={comment} onChange={e => setComment(e.target.value)} /></label>
      <label>Fichier à transmettre<input type="file" aria-invalid={Boolean(fieldErrors.file)} aria-describedby={fieldErrors.file ? 'lifecycle-file-error' : undefined} onChange={e => { setFile(e.target.files?.[0] || null); setFieldErrors(v => ({ ...v, file: '' })); }} />{fieldErrors.file && <small id="lifecycle-file-error" role="alert">{fieldErrors.file}</small>}</label>
      <button type="submit" disabled={busy}>Soumettre pour validation</button>
    </form>}
    <section className="prj-lifecycle-list"><h4>Historique de réception</h4>
      {!items.length ? <p>Aucun livrable soumis.</p> : items.map(item => <article key={item.id} className="prj-lifecycle-item">
        <header><strong>{item.titre}</strong><span className="ui-badge">{item.statut === 'ACCEPTE' ? 'Accepté' : item.statut === 'CORRECTION_REQUISE' ? 'Correction requise' : 'En attente'}</span><button type="button" onClick={() => downloadHistory(item)}>Exporter l’historique</button></header>
        {item.description && <p>{item.description}</p>}
        {item.versions.map(v => <div className="prj-lifecycle-version" key={v.id}>
          <div><strong>Version {v.numero}</strong> · {v.nomFichier} · {v.statut === 'ACCEPTE' ? 'Acceptée' : v.statut === 'CORRECTION_REQUISE' ? 'Correction demandée' : 'En attente'}</div>
          {v.commentaireSoumission && <p>Remise : {v.commentaireSoumission}</p>}{v.commentaireReponse && <p>Réponse : {v.commentaireReponse} <small>— {v.reponduPar}</small></p>}
          <button type="button" onClick={() => downloadFile(v)}>Télécharger</button>
          {!team && v.statut === 'EN_ATTENTE' && String(item.voletType).toUpperCase() === role && <div><button type="button" disabled={busy} onClick={() => decide(item, 'ACCEPTE')}>Accepter</button><button type="button" disabled={busy} onClick={() => decide(item, 'CORRECTION_REQUISE')}>Demander une correction</button></div>}
        </div>)}
        {team && item.statut === 'CORRECTION_REQUISE' && <form onSubmit={e => { e.preventDefault(); const f = e.currentTarget.elements.file.files[0]; if (!f) { setError('Sélectionnez le fichier corrigé avant de soumettre la nouvelle version.'); return; } const data = new FormData(); data.append('file', f); data.append('commentaire', e.currentTarget.elements.commentaire.value); run(() => api.post(`${base}/deliverables/${item.id}/versions`, data)); e.currentTarget.reset(); }}><label>Nouvelle version<input name="file" type="file" /></label><label>Commentaire<textarea name="commentaire" /></label><button disabled={busy}>Soumettre la version corrigée</button></form>}
      </article>)}
    </section>
    <section className="prj-closure-section"><h4>Clôture guidée</h4>
      {readiness && <><ul><li>Livrables acceptés : {readiness.acceptedDeliverables}/{readiness.totalDeliverables}</li><li>Tâches terminées : {readiness.completedTasks}/{readiness.totalTasks}</li><li>Décisions en attente : {readiness.pendingDecisions}</li><li>Documents transmis au dossier : {readiness.transmittedDocuments}</li></ul>
      {readiness.blockers?.length > 0 && <ul>{readiness.blockers.map(b => <li key={b.code}>{b.label}</li>)}</ul>}
      {dossier ? <button type="button" onClick={downloadDossier}>Télécharger le dossier de clôture PDF</button> : team && <button type="button" disabled={busy} onClick={handleCloseProject}>{busy ? 'Clôture…' : 'Clôturer le projet et générer le dossier'}</button>}</>}
    </section>
  </div>;
}
