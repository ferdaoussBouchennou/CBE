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
  // Formulaire 1 : Nouvelle demande (projet ou évolution)
  const [requestType, setRequestType] = useState(
    preSelectedProjectId ? 'EVOLUTION' : 'NOUVEAU_PROJET'
  );
  const [projetId, setProjetId] = useState(preSelectedProjectId || '');
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [besoin, setBesoin] = useState('TRANSFORMATION_DIGITALE');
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
      setError('L’intitulé de la demande est obligatoire.');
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
        besoin: besoin,
        echeanceSouhaitee: echeance || null,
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
    <div className="space-y-8 max-w-4xl">
      {/* Messages alertes */}
      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-medium">
          ✓ {message}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          PARTIE 1 : NOUVELLE DEMANDE (PROJET OU ÉVOLUTION)
         ══════════════════════════════════════════════════════════ */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center font-bold">
            <Icon name="send" size={18} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 m-0">Nouvelle demande</h3>
            <p className="text-xs text-slate-500 m-0 mt-0.5">
              Demander un nouveau projet d'accompagnement ou une évolution sur un projet existant.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Sélection du Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Type de la demande *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`p-3.5 rounded-xl border cursor-pointer flex items-center gap-3 transition-all ${
                  requestType === 'NOUVEAU_PROJET'
                    ? 'border-sky-500 bg-sky-50/60 ring-2 ring-sky-200 font-semibold text-sky-900'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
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
                  className="text-sky-600 focus:ring-sky-500"
                />
                <div className="text-xs">
                  <div className="font-bold">Nouveau projet</div>
                  <div className="text-[11px] text-slate-500">
                    Initier une nouvelle mission complète avec CBE
                  </div>
                </div>
              </label>

              <label
                className={`p-3.5 rounded-xl border cursor-pointer flex items-center gap-3 transition-all ${
                  requestType === 'EVOLUTION'
                    ? 'border-sky-500 bg-sky-50/60 ring-2 ring-sky-200 font-semibold text-sky-900'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="requestType"
                  value="EVOLUTION"
                  checked={requestType === 'EVOLUTION'}
                  onChange={() => setRequestType('EVOLUTION')}
                  className="text-sky-600 focus:ring-sky-500"
                />
                <div className="text-xs">
                  <div className="font-bold">Nouvelle fonctionnalité / Évolution</div>
                  <div className="text-[11px] text-slate-500">
                    Ajouter une étape, tâche ou besoin sur un projet existant
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Projet concerné (visible seulement pour Nouvelle fonctionnalité / Évolution) */}
          {requestType === 'EVOLUTION' && (
            <div className="pt-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Projet concerné *
              </label>
              <select
                value={projetId}
                onChange={(e) => setProjetId(e.target.value)}
                required
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
              >
                <option value="">Sélectionnez le projet concerné...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `[${p.code}] ` : ''}
                    {p.nom}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Intitulé */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Intitulé de la demande *
            </label>
            <input
              type="text"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              placeholder={
                requestType === 'NOUVEAU_PROJET'
                  ? 'Ex : Refonte du portail client, Audit sécurité...'
                  : 'Ex : Ajout d’une validation juridique, module reporting...'
              }
              required
              className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {/* Type d'accompagnement & Échéance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Domaine de besoin
              </label>
              <select
                value={besoin}
                onChange={(e) => setBesoin(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
              >
                <option value="TRANSFORMATION_DIGITALE">Transformation Digitale & Cloud</option>
                <option value="AUDIT_SECURITE">Audit & Sécurité des Systèmes</option>
                <option value="APPLICATION">Développement Applicatif</option>
                <option value="ERP_INTEGRATION">Intégration ERP & Métier</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Échéance souhaitée (optionnel)
              </label>
              <input
                type="date"
                value={echeance}
                onChange={(e) => setEcheance(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Description détaillée des objectifs *
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Précisez le contexte, les contraintes et les résultats attendus..."
              required
              className="w-full text-xs p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-y"
            />
          </div>

          {/* Pièce jointe optionnelle */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Pièce jointe explicative (cahier des charges, schéma...)
            </label>
            <div className="flex items-center gap-3">
              <label className="cursor-pointer text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 rounded-lg border border-slate-300 transition-colors flex items-center gap-2">
                <Icon name="upload" size={13} />
                <span>{file ? file.name : 'Choisir un fichier (optionnel)'}</span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
              {file && (
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="text-slate-400 hover:text-rose-600 text-xs"
                >
                  ✕ Retirer
                </button>
              )}
            </div>
          </div>

          <div className="pt-3 flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs transition-colors shadow-sm disabled:opacity-50"
            >
              {submitting ? 'Transmission en cours...' : 'Transmettre la demande'}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50 text-xs font-medium transition-colors"
              >
                Annuler
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
