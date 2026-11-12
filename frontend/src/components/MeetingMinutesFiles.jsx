import { useEffect, useRef, useState } from 'react';
import api from '../api/axios';
import Icon from './Icon';
import './MeetingMinutesFiles.css';

export default function MeetingMinutesFiles({ meetingId, canUpload = false }) {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get(`/reunions/${meetingId}/pieces-jointes`)
      .then(({ data }) => { if (active) setFiles(Array.isArray(data) ? data : []); })
      .catch((e) => {
        if (!active) return;
        const status = e.response?.status;
        if (!status) setError('Serveur indisponible. Vérifiez que le backend est démarré.');
        else if (status === 401) setError('Votre session a expiré. Reconnectez-vous pour consulter le PV.');
        else if (status === 403) setError('Vous n’avez pas accès aux documents de cette réunion.');
        else if (status === 404) setError('Fonction PV absente du backend actif. Redémarrez le backend avec le code à jour.');
        else setError('Le backend n’a pas pu charger les fichiers du PV. Redémarrez-le et réessayez.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [meetingId]);

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    const form = new FormData();
    form.append('file', file);
    setUploading(true);
    try {
      const { data } = await api.post(`/reunions/${meetingId}/pieces-jointes`, form);
      setFiles((current) => [data, ...current]);
    } catch (e) {
      setError(e.response?.data?.error || 'Impossible d’envoyer le PV. Réessayez.');
    } finally {
      setUploading(false);
    }
  };

  const download = async (file) => {
    setError('');
    try {
      const { data } = await api.get(`/documents/${file.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.nom || 'compte-rendu';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('Impossible de télécharger ce document.');
    }
  };

  return (
    <section className="meeting-minutes-files" aria-label="Documents du procès-verbal">
      <div className="meeting-minutes-heading"><Icon name="file" size={16} /><strong>Document du procès-verbal</strong></div>
      {loading ? <p className="meeting-minutes-muted">Chargement…</p> : files.length > 0 ? (
        <ul className="meeting-minutes-list">
          {files.map((file) => <li key={file.id}>
            <span><Icon name="file" size={15} />{file.nom}</span>
            <button type="button" onClick={() => download(file)}>Télécharger</button>
          </li>)}
        </ul>
      ) : <p className="meeting-minutes-muted">Aucun fichier PV ajouté.</p>}
      {canUpload && <>
        <input ref={inputRef} type="file" accept=".pdf,.doc,.docx,.odt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text" onChange={upload} hidden />
        <button type="button" className="meeting-minutes-upload" disabled={uploading} onClick={() => inputRef.current?.click()}>
          <Icon name="upload" size={15} />{uploading ? 'Envoi du PV…' : files.length ? 'Ajouter un document PV' : 'Déposer le document PV'}
        </button>
        <small>Formats PDF, DOC, DOCX ou ODT · 20 Mo maximum</small>
      </>}
      {error && <p className="meeting-minutes-error" role="alert">{error}</p>}
    </section>
  );
}
