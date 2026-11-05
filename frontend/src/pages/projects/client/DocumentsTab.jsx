// src/pages/projects/client/DocumentsTab.jsx
import React, { useState } from 'react';
import Icon from '../../../components/Icon';

export default function DocumentsTab({
  documents = [],
  loading = false,
  isClosed,
  onUploadDoc,
  onDownloadDoc,
}) {
  const [fileToUpload, setFileToUpload] = useState(null);
  const [uploading, setUploading] = useState(false);

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!fileToUpload) return;
    try {
      setUploading(true);
      await onUploadDoc(fileToUpload);
      setFileToUpload(null);
    } catch (err) {
      alert('Erreur lors du téléversement du document.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── En-tête : Carte "n documents rattachés" & Téléversement ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 font-bold text-lg">
            {documents.length}
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 m-0">Documents rattachés</h3>
            <p className="text-xs text-slate-500 m-0 mt-0.5">
              {documents.length} document{documents.length > 1 ? 's' : ''} disponible{documents.length > 1 ? 's' : ''} sur ce projet
            </p>
          </div>
        </div>

        {/* Formulaire de téléversement */}
        {!isClosed && (
          <form onSubmit={handleUploadSubmit} className="flex items-center gap-2">
            <label className="cursor-pointer text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 px-3 py-2 rounded-lg border border-slate-300 transition-colors flex items-center gap-1.5">
              <Icon name="upload" size={13} />
              <span className="truncate max-w-[160px]">
                {fileToUpload ? fileToUpload.name : 'Choisir un fichier'}
              </span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => setFileToUpload(e.target.files?.[0] || null)}
              />
            </label>

            {fileToUpload && (
              <button
                type="submit"
                disabled={uploading}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white shadow-sm transition-colors disabled:opacity-50"
              >
                {uploading ? 'Envoi...' : 'Téléverser'}
              </button>
            )}
          </form>
        )}
      </div>

      {/* ── Liste des documents (Nom, déposé par, date) ── */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Chargement des documents...
          </div>
        ) : documents.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-1">
            <p className="text-xs font-medium">Aucun document déposé pour ce projet.</p>
            {!isClosed && (
              <p className="text-[11px] text-slate-400">
                Utilisez le bouton « Choisir un fichier » ci-dessus pour téléverser votre premier livrable.
              </p>
            )}
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Nom du document</th>
                <th className="py-3 px-4">Déposé par</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => {
                const dateStr = doc.createdAt
                  ? new Date(doc.createdAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '—';

                return (
                  <tr key={doc.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <Icon name="file" size={15} className="text-sky-600 flex-shrink-0" />
                        <span className="truncate max-w-xs">{doc.nom || 'Document'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {doc.deposeParNom || 'Entreprise CBE'}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{dateStr}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDownloadDoc(doc)}
                        className="px-2.5 py-1 text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-md transition-colors inline-flex items-center gap-1"
                      >
                        <Icon name="download" size={12} />
                        <span>Télécharger</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
