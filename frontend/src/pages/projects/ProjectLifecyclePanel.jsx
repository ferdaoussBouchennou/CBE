import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import { Badge, Button, Card, EmptyState, FileDropzone, FormField, Modal, Toast } from '../../components/ui';
import './ProjectLifecyclePanel.css';

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}
function formatDate(value) { return value ? new Date(value).toLocaleString('fr-FR') : '—'; }

export default function ProjectLifecyclePanel({ project, currentUser, onProjectClosed }) {
  const [items, setItems] = useState([]); const [readiness, setReadiness] = useState(null); const [dossier, setDossier] = useState(null);
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [comment, setComment] = useState('');
  const [voletId, setVoletId] = useState(''); const [file, setFile] = useState(null); const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [confirmClose, setConfirmClose] = useState(false); const [confirmed, setConfirmed] = useState(false);
  const base = `/projects/${project.id}`; const team = (currentUser?.role || '').toUpperCase() === 'ENTREPRISE';
  const closed = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes((project?.statut || '').toUpperCase()) || Boolean(dossier);
  const activeVolets = (project.volets || []).filter(v => v.statut === 'ACTIF');
  const canSubmit = Boolean(title.trim() && voletId && file && !closed && team);
  const refresh = useCallback(async () => {
    if (!project?.id) return;
    try {
      const [deliverables, checklist, closure] = await Promise.all([
        api.get(`${base}/deliverables`), api.get(`${base}/closure/readiness`), api.get(`${base}/closure`),
      ]);
      setItems(deliverables.data || []); setReadiness(checklist.data || null); setDossier(closure.data || null);
    } catch (e) { setError(e.response?.data?.error || 'Impossible de charger le suivi des livrables.'); }
  }, [base, project?.id]);
  useEffect(() => { refresh(); }, [refresh]);
  const run = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); await refresh(); if (success) setMessage(success); }
    catch (e) { setError(e.response?.data?.error || e.response?.data?.message || e.response?.data?.detail || 'La demande a échoué.'); }
    finally { setBusy(false); }
  };
  const submitNew = e => {
    e.preventDefault(); const next = {};
    if (!title.trim()) next.title = 'Le titre est obligatoire.';
    if (!voletId) next.voletId = 'Choisissez un destinataire.';
    if (!file) next.file = 'Choisissez un fichier.';
    setFieldErrors(next); if (Object.keys(next).length) return;
    const data = new FormData(); data.append('file', file); data.append('voletId', voletId); data.append('titre', title); data.append('description', description); data.append('commentaire', comment);
    e.currentTarget.reset();
    run(async () => { await api.post(`${base}/deliverables`, data); setTitle(''); setDescription(''); setComment(''); setFile(null); setVoletId(''); setFieldErrors({}); }, 'Livrable transmis pour validation.');
  };
  const decide = (item, decision) => {
    const commentaire = window.prompt(decision === 'ACCEPTE' ? 'Commentaire (facultatif)' : 'Précisez les corrections demandées');
    if (decision === 'CORRECTION_REQUISE' && commentaire == null) return;
    if (decision === 'CORRECTION_REQUISE' && !commentaire.trim()) { setError('Précisez les corrections demandées.'); return; }
    run(() => api.post(`${base}/deliverables/${item.id}/decision`, { decision, commentaire: commentaire || '' }), 'Réponse enregistrée.');
  };
  const blockers = readiness?.blockers || []; const totalChecks = (readiness?.totalDeliverables || 0) + (readiness?.totalTasks || 0) + (readiness?.pendingDecisions || 0);
  const completedChecks = (readiness?.acceptedDeliverables || 0) + (readiness?.completedTasks || 0);
  const progress = totalChecks ? Math.round(completedChecks / totalChecks * 100) : 100;
  const checklist = useMemo(() => readiness ? [
    { label: 'Livrables acceptés', count: `${readiness.acceptedDeliverables}/${readiness.totalDeliverables}`, ok: !blockers.some(b => b.code === 'LIVRABLES') },
    { label: 'Tâches terminées', count: `${readiness.completedTasks}/${readiness.totalTasks}`, ok: !blockers.some(b => b.code === 'TACHES') },
    { label: 'Décisions traitées', count: readiness.pendingDecisions ? `${readiness.pendingDecisions} en attente` : 'Tout est traité', ok: !readiness.pendingDecisions },
  ] : [], [readiness, blockers]);
  const closeProject = () => run(async () => {
    const response = await api.post(`${base}/closure`); setDossier(response.data || null); setConfirmClose(false); setConfirmed(false); await onProjectClosed?.();
  }, 'Projet clôturé. Le dossier partagé est prêt à télécharger.');
  const downloadDossier = async () => {
    try { const response = await api.get(`${base}/closure/pdf`, { responseType: 'blob' }); saveBlob(response.data, `dossier-cloture-${project.code || project.id}.pdf`); }
    catch (e) { setError(e.response?.data?.error || 'Impossible de télécharger le dossier PDF.'); }
  };
  const downloadFile = async version => {
    try { const response = await api.get(`/documents/${version.documentId}/download`, { responseType: 'blob' }); saveBlob(response.data, version.nomFichier); }
    catch (e) { setError(e.response?.data?.error || 'Téléchargement impossible.'); }
  };
  const labelVolet = volet => volet.type === 'CLIENT' ? 'Client' : `Partenaire — ${volet.partenaireNom || 'Partenaire'}`;
  const latestVersion = item => [...(item.versions || [])].sort((a, b) => b.numero - a.numero)[0];
  return <div className="lifecycle-shell">
    <Toast message={message} onClose={() => setMessage('')} />
    {error && <div className="lifecycle-error" role="alert">{error}<button type="button" aria-label="Fermer le message" onClick={() => setError('')}>×</button></div>}
    <div className="lifecycle-layout">
      <div className="lifecycle-main">
        {!closed && team && <Card className="lifecycle-card"><header className="lifecycle-section-head"><span className="lifecycle-eyebrow">TRANSMISSION</span><h3>Soumettre un livrable</h3><p>Transmettez un fichier au client ou au partenaire concerné.</p></header>
          <form className="lifecycle-form" onSubmit={submitNew} noValidate>
            <FormField label="Titre *" htmlFor="lifecycle-title" error={fieldErrors.title || (touched.title && !title.trim() ? 'Le titre est obligatoire.' : '')}><input id="lifecycle-title" className="ui-field-control" value={title} onBlur={() => setTouched(v => ({ ...v, title: true }))} onChange={e => { setTitle(e.target.value); setFieldErrors(v => ({ ...v, title: '' })); }} aria-invalid={Boolean(fieldErrors.title || (touched.title && !title.trim()))} /></FormField>
            <FormField label="Volet destinataire *" htmlFor="lifecycle-recipient" error={fieldErrors.voletId || (touched.voletId && !voletId ? 'Choisissez un destinataire.' : '')}><select id="lifecycle-recipient" className="ui-select" value={voletId} onBlur={() => setTouched(v => ({ ...v, voletId: true }))} onChange={e => { setVoletId(e.target.value); setFieldErrors(v => ({ ...v, voletId: '' })); }} aria-invalid={Boolean(fieldErrors.voletId || (touched.voletId && !voletId))}><option value="">Sélectionner</option>{activeVolets.map(v => <option key={v.id} value={v.id}>{labelVolet(v)}</option>)}</select></FormField>
            <FormField label="Description" htmlFor="lifecycle-description" className="lifecycle-wide"><textarea id="lifecycle-description" className="ui-field-control lifecycle-textarea" value={description} onChange={e => setDescription(e.target.value)} /></FormField>
            <FormField label="Fichier *" htmlFor="lifecycle-file" error={fieldErrors.file} help="10 Mo maximum · PDF, image ou document Office" className="lifecycle-wide"><FileDropzone id="lifecycle-file" file={file} onChange={f => { setFile(f); setFieldErrors(v => ({ ...v, file: '' })); }} label="Choisir un fichier ou le déposer ici" /></FormField>
            <details className="lifecycle-comment lifecycle-wide"><summary>Ajouter un commentaire de remise</summary><FormField label="Commentaire de remise" htmlFor="lifecycle-comment"><textarea id="lifecycle-comment" className="ui-field-control lifecycle-textarea" value={comment} onChange={e => setComment(e.target.value)} /></FormField></details>
            <div className="lifecycle-form-actions"><Button type="submit" disabled={!canSubmit || busy} loading={busy}>Soumettre pour validation</Button></div>
          </form>
        </Card>}
        <Card className="lifecycle-card"><header className="lifecycle-section-head"><span className="lifecycle-eyebrow">SUIVI</span><h3>Historique des livrables</h3></header>
          {!items.length ? <EmptyState title="Aucun livrable transmis">Les livrables envoyés à votre volet apparaîtront ici.</EmptyState> : <div className="lifecycle-list">{items.map(item => {
            const version = latestVersion(item); const status = item.statut || 'EN_ATTENTE'; const statusText = status === 'ACCEPTE' ? 'Accepté' : status === 'CORRECTION_REQUISE' ? 'Correction requise' : 'En attente';
            return <article key={item.id} className="lifecycle-item"><div className="lifecycle-item-top"><div><h4>{item.titre}</h4><p>{item.description || 'Aucune description'}</p></div><Badge className={`lifecycle-badge lifecycle-badge--${status.toLowerCase()}`}>{statusText}</Badge></div>
              <div className="lifecycle-item-meta"><span>{item.voletType === 'CLIENT' ? 'Client' : 'Partenaire'}</span><span>{version?.soumisPar || '—'}</span><span>{formatDate(version?.createdAt)}</span></div>
              {(item.versions || []).map(v => <div className="lifecycle-version" key={v.id}><button type="button" className="lifecycle-file-link" onClick={() => downloadFile(v)}>{v.nomFichier} · version {v.numero} · Télécharger</button>{v.commentaireSoumission && <p>Remise : {v.commentaireSoumission}</p>}{v.commentaireReponse && <p className="lifecycle-response">Réponse de {v.reponduPar || 'destinataire'} : {v.commentaireReponse}</p>}
                {!team && v.statut === 'EN_ATTENTE' && String(item.voletType).toUpperCase() === (currentUser?.role || '').toUpperCase() && !closed && <div className="lifecycle-review-actions"><Button variant="secondary" disabled={busy} onClick={() => decide(item, 'ACCEPTE')}>Accepter</Button><Button variant="secondary" disabled={busy} onClick={() => decide(item, 'CORRECTION_REQUISE')}>Demander une correction</Button></div>}
              </div>)}</article>;
          })}</div>}
        </Card>
      </div>
      <aside className="lifecycle-aside"><Card className="lifecycle-closure-card"><header className="lifecycle-section-head"><span className="lifecycle-eyebrow">SYNTHÈSE</span><h3>Clôture du projet</h3></header>
        {closed ? <><div className="lifecycle-closed-banner"><strong>Projet clôturé</strong><span>Le {formatDate(dossier?.closedAt || dossier?.createdAt)}</span></div><p className="lifecycle-muted">Le contenu de cet onglet est en lecture seule.</p><Button onClick={downloadDossier}>Télécharger le dossier de clôture</Button></> : <>
          <ul className="lifecycle-checklist">{checklist.map(row => <li key={row.label} className={row.ok ? 'is-ok' : 'is-blocked'}><span aria-hidden="true">{row.ok ? '✓' : '!'}</span><span>{row.label}</span><strong>{row.count}</strong></li>)}</ul>
          <div className="lifecycle-progress-label"><span>Avancement de clôture</span><strong>{progress}%</strong></div><div className="lifecycle-progress" role="progressbar" aria-label="Avancement de clôture" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${progress}%` }} /></div>
          <p className="lifecycle-doc-count">Documents transmis au dossier : <strong>{readiness?.transmittedDocuments ?? 0}</strong></p>
          {blockers.length > 0 && <p className="lifecycle-blocker-summary">À traiter : {blockers.map(b => b.label).join(' · ')}</p>}
          {team && <span className="lifecycle-close-wrap" title={blockers.length ? blockers.map(b => b.label).join(' · ') : ''}><Button variant="danger" disabled={busy || !readiness?.ready} onClick={() => { setConfirmed(false); setConfirmClose(true); }}>Clôturer le projet</Button></span>}
        </>}
      </Card></aside>
    </div>
    <Modal open={confirmClose} title="Confirmer la clôture" onClose={() => setConfirmClose(false)} footer={<><Button variant="secondary" onClick={() => setConfirmClose(false)}>Annuler</Button><Button variant="danger" disabled={!confirmed || busy} loading={busy} onClick={closeProject}>Confirmer la clôture</Button></>}>
      <p>La clôture archivera le projet et générera son dossier de clôture.</p><label className="lifecycle-confirm-check"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />Je confirme la clôture de ce projet.</label>
    </Modal>
  </div>;
}
