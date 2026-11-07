// src/pages/projects/client/DocumentsTab.jsx
import React, { useState } from 'react';
import Icon from '../../../components/Icon';

export default function DocumentsTab({
  documents = [],
  loading = false,
  isClosed,
  onUploadDoc,
  onDownloadDoc,
  onError,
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
      onError?.(err?.response?.data?.error || 'Erreur lors du téléversement du document.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="client-stack">
      {/* ── En-tête : Carte "n documents rattachés" & Téléversement ── */}
      <div className="client-card client-detail-head">
        <div className="client-card-head-titles">
          <div className="client-card-icon">{documents.length}</div>
          <div>
            <h3 className="client-card-title">Documents rattachés</h3>
            <p className="client-card-sub">
              {documents.length} document{documents.length > 1 ? 's' : ''} disponible{documents.length > 1 ? 's' : ''} sur ce projet
            </p>
          </div>
        </div>

        {/* Formulaire de téléversement */}
        {!isClosed && (
          <form onSubmit={handleUploadSubmit} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <label className="client-file-label">
              <Icon name="upload" size={13} />
              <span style={{ maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {fileToUpload ? fileToUpload.name : 'Choisir un fichier'}
              </span>
              <input
                type="file"
                className="client-hidden-input"
                onChange={(e) => setFileToUpload(e.target.files?.[0] || null)}
              />
            </label>

            {fileToUpload && (
              <button
                type="submit"
                disabled={uploading}
                className="client-btn-primary client-btn-sm"
              >
                {uploading ? 'Envoi...' : 'Téléverser'}
              </button>
            )}
          </form>
        )}
      </div>

      {/* ── Liste des documents (Nom, déposé par, date) ── */}
      <div className="client-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div className="client-chat-empty">Chargement des documents...</div>
        ) : documents.length === 0 ? (
          <div className="client-chat-empty">
            <p style={{ margin: 0, fontWeight: 500 }}>Aucun document déposé pour ce projet.</p>
            {!isClosed && (
              <p style={{ margin: '4px 0 0', fontSize: '11.5px' }}>
                Utilisez le bouton « Choisir un fichier » ci-dessus pour téléverser votre premier livrable.
              </p>
            )}
          </div>
        ) : (
          <div className="client-table-wrap">
            <table className="client-table">
              <thead>
                <tr>
                  <th>Nom du document</th>
                  <th>Déposé par</th>
                  <th>Date</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => {
                  const dateStr = doc.createdAt
                    ? new Date(doc.createdAt).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '—';

                  return (
                    <tr key={doc.id}>
                      <td>
                        <div className="client-doc-name">
                          <Icon name="file" size={15} />
                          <span>{doc.nom || 'Document'}</span>
                        </div>
                      </td>
                      <td>{doc.deposeParNom || 'Entreprise CBE'}</td>
                      <td>{dateStr}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => onDownloadDoc(doc)}
                          className="client-doc-download"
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
          </div>
        )}
      </div>
    </div>
  );
}
