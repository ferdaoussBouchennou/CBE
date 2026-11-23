import React from 'react';
import Icon from './Icon';
import './ProjetsAssociesModal.css';

export default function ProjetsAssociesModal({ isOpen, onClose, entityName, entityType = 'partenaire', projets = [] }) {
  if (!isOpen) return null;

  return (
    <div className="assoc-modal-overlay" onClick={onClose}>
      <div className="assoc-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="assoc-modal-header">
          <div className="assoc-modal-header-icon">
            <Icon name="folder" size={20} />
          </div>
          <div>
            <h3 className="assoc-modal-title">Projets associés</h3>
            <p className="assoc-modal-subtitle">
              {entityType === 'partenaire' ? 'Partenaire' : entityType === 'client' ? 'Client' : 'Manager'} : <strong>{entityName}</strong>
            </p>
          </div>
          <button type="button" className="assoc-modal-close-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>

        <div className="assoc-modal-body">
          {projets.length === 0 ? (
            <div className="assoc-modal-empty">
              <Icon name="folder" size={32} />
              <p>Aucun projet associé pour le moment.</p>
            </div>
          ) : (
            <div className="assoc-modal-list">
              {projets.map((p, idx) => {
                const code = p.code || `PRJ-0${p.projetId || p.id || idx + 1}`;
                const nom = p.nom || p.titre || code;
                const isFerme = p.voletStatut === 'FERME' || ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes((p.statut || '').toUpperCase());
                return (
                  <div key={p.projetId || p.id || idx} className="assoc-project-item">
                    <div className="assoc-project-info">
                      <span className="assoc-project-code">{code}</span>
                      <strong className="assoc-project-name">{nom}</strong>
                      {p.voletType && <span className="assoc-project-volet">Volet {p.voletType.toLowerCase()}</span>}
                    </div>
                    <span className={`assoc-project-status ${isFerme ? 'ferme' : 'actif'}`}>
                      <span className="assoc-status-dot" />
                      <span>{isFerme ? 'Fermé / Clôturé' : 'Actif'}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="assoc-modal-footer">
          <span>{projets.length} projet{projets.length > 1 ? 's' : ''} au total</span>
          <button type="button" className="assoc-modal-btn-close" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
