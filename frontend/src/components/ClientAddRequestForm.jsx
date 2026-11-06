// src/components/ClientAddRequestForm.jsx
import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import Icon from './Icon';

export default function ClientAddRequestForm({
  projects = [],
  preSelectedProjectId = null,
  onCreated,
  onCancel,
}) {
  // Formulaire : Nouvelle demande (nouveau projet ou évolution)
  const [requestType, setRequestType] = useState(
    preSelectedProjectId ? 'EVOLUTION' : 'NOUVEAU_PROJET'
  );
  const [projetId, setProjetId] = useState(preSelectedProjectId || '');
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [priorite, setPriorite] = useState('NORMALE');
  const [echeance, setEcheance] = useState('');
  const [file, setFile] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (preSelectedProjectId) {
      setRequestType('EVOLUTION');
      setProjetId(preSelectedProjectId);
    }
  }, [preSelectedProjectId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (requestType === 'EVOLUTION' && !projetId) {
      setError('Veuillez sélectionner le projet concerné par cette évolution.');
      return;
    }
    if (!titre.trim()) {
      setError('Le titre de la demande est obligatoire.');
      return;
    }

    setSubmitting(true);
    setError('');
    setMessage('');

    try {
      const selectedProj = projects.find((p) => String(p.id) === String(projetId));
      const fullTitle =
        requestType === 'EVOLUTION' && selectedProj
          ? `[Évolution - ${selectedProj.nom}] ${titre.trim()}`
          : titre.trim();

      // 1. Enregistrement de la demande
      await api.post('/demandes', {
        titre: fullTitle,
        description: description.trim(),
        echeanceSouhaitee: requestType === 'NOUVEAU_PROJET' ? echeance || null : null,
        priorite: requestType === 'EVOLUTION' ? priorite : null,
      });

      // 2. Si un fichier a été joint et qu'un projet est identifié, on l'attache
      if (file && projetId) {
        try {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('projetId', projetId);
          await api.post('/documents/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch (uploadErr) {
          console.warn('Document non attaché:', uploadErr);
        }
      }

      setMessage('Votre demande a bien été transmise à l’équipe CBE.');
      setTitre('');
      setDescription('');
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
          {/* Sélection du type */}
          <div className="client-form-field">
            <span className="client-form-label">Type de demande *</span>
            <div className="client-type-grid">
              <label
                className={`client-type-card ${
                  requestType === 'NOUVEAU_PROJET' ? 'active' : ''
                }`}
              >
                <input
                  type="radio"
                  name="requestType"
                  value="NOUVEAU_PROJET"
                  checked={requestType === 'NOUVEAU_PROJET'}
                  onChange={() => {
                    setRequestType('NOUVEAU_PROJET');
                    setProjetId('');
                  }}
                  className="client-hidden-input"
                />
                <div className="client-card-icon">
                  <Icon name="folder" size={18} />
                </div>
                <div>
                  <div className="client-type-card-title">Nouveau projet</div>
                  <div className="client-type-card-sub">
                    Initier une nouvelle mission complète avec CBE
                  </div>
                </div>
              </label>

              <label
                className={`client-type-card ${
                  requestType === 'EVOLUTION' ? 'active' : ''
                }`}
              >
                <input
                  type="radio"
                  name="requestType"
                  value="EVOLUTION"
                  checked={requestType === 'EVOLUTION'}
                  onChange={() => setRequestType('EVOLUTION')}
                  className="client-hidden-input"
                />
                <div className="client-card-icon amber">
                  <Icon name="workflow" size={18} />
                </div>
                <div>
                  <div className="client-type-card-title">Évolution d'un projet existant</div>
                  <div className="client-type-card-sub">
                    Ajouter une étape, une tâche ou un besoin sur un projet existant
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Projet concerné (Évolution uniquement) */}
          {requestType === 'EVOLUTION' && (
            <div className="client-form-field">
              <label className="client-form-label">Projet concerné *</label>
              <select
                value={projetId}
                onChange={(e) => setProjetId(e.target.value)}
                required
                className="client-form-select"
              >
                <option value="">Sélectionnez le projet concerné…</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `[${p.code}] ` : ''}
                    {p.nom}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Titre */}
          <div className="client-form-field">
            <label className="client-form-label">Titre *</label>
            <input
              type="text"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              placeholder={
                requestType === 'NOUVEAU_PROJET'
                  ? 'Ex : Refonte du portail client, Audit sécurité…'
                  : 'Ex : Ajout d’une validation juridique, module reporting…'
              }
              required
              className="client-form-input"
            />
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

          {/* Échéance (Nouveau projet) ou Priorité (Évolution) */}
          {requestType === 'NOUVEAU_PROJET' ? (
            <div className="client-form-field">
              <label className="client-form-label">Échéance souhaitée (optionnelle)</label>
              <input
                type="date"
                value={echeance}
                onChange={(e) => setEcheance(e.target.value)}
                className="client-form-input"
              />
            </div>
          ) : (
            <div className="client-form-field">
              <label className="client-form-label">Priorité</label>
              <select
                value={priorite}
                onChange={(e) => setPriorite(e.target.value)}
                className="client-form-select"
              >
                <option value="BASSE">Basse</option>
                <option value="NORMALE">Normale</option>
                <option value="HAUTE">Haute</option>
              </select>
            </div>
          )}

          {/* Pièce jointe (optionnelle) */}
          <div className="client-form-field">
            <label className="client-form-label">Pièce jointe (optionnelle)</label>
            <div className="client-file-wrap">
              <label className="client-file-label">
                <Icon name="upload" size={14} />
                <span>{file ? file.name : 'Joindre un fichier (optionnel)'}</span>
                <input
                  type="file"
                  className="client-hidden-input"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
              {file && (
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="client-file-remove"
                >
                  ✕ Retirer
                </button>
              )}
            </div>
          </div>

          <div className="client-form-actions">
            <button type="submit" disabled={submitting} className="client-btn-primary">
              {submitting ? 'Transmission…' : 'Transmettre la demande'}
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
