// src/components/ClientAddRequestForm.jsx
// Page complète « Nouvelle demande » : réservée aux demandes de NOUVEAU PROJET.
// Les demandes d'évolution se déposent via le bloc compact du détail projet.
import React, { useState } from 'react';
import api from '../api/axios';
import { FileDropzone } from './ui';

export default function ClientAddRequestForm({ onCreated, onCancel }) {
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [echeance, setEcheance] = useState('');
  const [file, setFile] = useState(null);
  const [pendingUpload, setPendingUpload] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!titre.trim()) {
      setError('Le titre de la demande est obligatoire.');
      return;
    }

    setSubmitting(true);
    setError('');
    setMessage('');

    try {
      let demandeId = pendingUpload?.demandeId;
      if (!demandeId) {
      const created = await api.post('/demandes', {
        titre: titre.trim(),
        description: description.trim() || null,
        echeanceSouhaitee: echeance || null,
        type: 'NOUVEAU_PROJET',
      });
      demandeId = created.data?.id;
      }

      if (file && demandeId) {
        try {
          const data = new FormData(); data.append('file', file);
          await api.post(`/demandes/${demandeId}/pieces-jointes`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
          setPendingUpload(null);
        } catch (uploadError) {
          setPendingUpload({ demandeId });
          setMessage('Demande envoyée, mais le fichier n’a pas pu être joint. Vous pouvez réessayer.');
          return;
        }
      }

      setMessage('Votre demande a bien été transmise à l’équipe CBE.');
      setTitre('');
      setDescription('');
      setEcheance('');
      setFile(null);
      if (onCreated) {
        setTimeout(() => {
          onCreated();
        }, 1200);
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || 'Erreur lors de la transmission de la demande.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="client-stack">
      {/* Messages alertes */}
      {error && <div className="client-alert error">{error}</div>}
      {message && <div className="client-alert success">✓ {message}</div>}

      <div className="client-card client-form-card">
        <form onSubmit={handleSubmit} className="client-form">
          {/* Titre */}
          <div className="client-form-field">
            <label className="client-form-label">Titre *</label>
            <input
              type="text"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Ex : Refonte du portail client, Audit sécurité…"
              required
              className="client-form-input"
            />
          </div>

          <div className="client-form-field">
            <label className="client-form-label">Fichier (optionnel)</label>
            <FileDropzone file={file} onChange={setFile} />
          </div>

          {/* Description */}
          <div className="client-form-field">
            <label className="client-form-label">Description *</label>
            <textarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Précisez le contexte, les contraintes et les résultats attendus…"
              required
              className="client-form-textarea"
            />
          </div>

          {/* Échéance souhaitée */}
          <div className="client-form-field">
            <label className="client-form-label">Échéance souhaitée (optionnelle)</label>
            <input
              type="date"
              value={echeance}
              onChange={(e) => setEcheance(e.target.value)}
              className="client-form-input"
            />
          </div>

          <div className="client-form-actions">
            <button type="submit" disabled={submitting || (pendingUpload && !file)} className="client-btn-primary">
              {submitting ? 'Transmission…' : pendingUpload ? 'Réessayer le fichier' : 'Transmettre la demande'}
            </button>
            {onCancel && (
              <button type="button" onClick={onCancel} className="client-btn-secondary">
                Annuler
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
