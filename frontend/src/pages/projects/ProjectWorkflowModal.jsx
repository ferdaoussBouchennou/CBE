// src/pages/projects/ProjectWorkflowModal.jsx
import { useState } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './projects.css';

export default function ProjectWorkflowModal({
  project,
  isOpen,
  onClose,
  onProjectUpdated
}) {
  const [activeVoletIdx, setActiveVoletIdx] = useState(0);
  const [loadingStepId, setLoadingStepId] = useState(null);
  const [actionError, setActionError] = useState('');

  if (!isOpen || !project) return null;

  const volets = project.volets || [];
  const currentVolet = volets[activeVoletIdx] || volets[0];

  const handleDecision = async (stepId, action) => {
    try {
      setLoadingStepId(stepId);
      setActionError('');

      await api.patch(`/projects/steps/${stepId}/decision`, {
        action: action,
        commentaire: action === 'APPROUVER' ? 'Étape approuvée avec succès' : 'Étape rejetée'
      });

      // Rafraîchir les données complètes du projet
      const res = await api.get(`/projects/${project.id}`);
      if (onProjectUpdated) {
        onProjectUpdated(res.data);
      }
    } catch (err) {
      console.error('Erreur décision étape workflow:', err);
      setActionError(err.response?.data?.error || err.message || 'Impossible d’enregistrer la décision.');
    } finally {
      setLoadingStepId(null);
    }
  };

  const getStepStatusBadge = (statut) => {
    switch (statut) {
      case 'VALIDEE':
        return { label: 'Validée', className: 'prj-step-status-validee', icon: 'check' };
      case 'EN_COURS':
        return { label: 'En cours', className: 'prj-step-status-encours', icon: 'loader' };
      case 'REJETEE':
        return { label: 'Rejetée', className: 'prj-step-status-rejetee', icon: 'x' };
      case 'A_VENIR':
      default:
        return { label: 'À venir', className: 'prj-step-status-avenir', icon: 'clock' };
    }
  };

  return (
    <div className="prj-modal-overlay" onClick={onClose}>
      <div
        className="prj-modal-container"
        style={{ maxWidth: '820px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="prj-modal-header">
          <div className="prj-modal-title-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="prj-card-code" style={{ fontSize: '13px' }}>{project.code}</span>
              <span className={`prj-status-pill prj-status-${(project.statut || 'encours').toLowerCase().replace(/\s+/g, '')}`}>
                <span className="prj-status-dot" />
                <span>{project.statut}</span>
              </span>
            </div>
            <h2 className="prj-modal-title" style={{ marginTop: '4px' }}>{project.nom}</h2>
            <p className="prj-modal-subtitle">
              Client : <strong>{project.clientNom || 'Non renseigné'}</strong> • Manager : <strong>{project.managerNom || project.manager || 'Non assigné'}</strong>
            </p>
          </div>
          <button type="button" className="prj-modal-btn-close" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="prj-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          {actionError && (
            <div className="prj-alert-error" style={{ marginBottom: '16px' }}>
              <Icon name="alert" size={16} />
              <span>{actionError}</span>
            </div>
          )}

          {/* Description & Metas */}
          {project.description && (
            <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', fontSize: '14px', color: '#475569' }}>
              {project.description}
            </div>
          )}

          {/* Avancement */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px', fontWeight: '600' }}>
              <span style={{ color: '#64748b' }}>Progression globale du workflow</span>
              <span style={{ color: '#0f172a' }}>{project.avancement || 0}%</span>
            </div>
            <div className="prj-progress-bar-track" style={{ height: '8px' }}>
              <div
                className="prj-progress-bar-fill"
                style={{ width: `${Math.min(100, Math.max(0, project.avancement || 0))}%` }}
              />
            </div>
          </div>

          {/* Volets Navigation Tabs */}
          <div style={{ display: 'flex', gap: '10px', borderBottom: '2px solid #e2e8f0', marginBottom: '20px' }}>
            {volets.map((v, idx) => {
              const isClient = v.type === 'CLIENT';
              const label = isClient ? 'Volet Client' : `Volet Partenaire : ${v.partenaireNom || 'Partenaire'}`;
              const isActive = idx === activeVoletIdx;
              return (
                <button
                  key={v.id || idx}
                  type="button"
                  onClick={() => setActiveVoletIdx(idx)}
                  style={{
                    padding: '10px 16px',
                    border: 'none',
                    borderBottom: isActive ? '3px solid #2563eb' : '3px solid transparent',
                    background: 'transparent',
                    color: isActive ? '#2563eb' : '#64748b',
                    fontWeight: isActive ? '700' : '500',
                    fontSize: '14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '-2px'
                  }}
                >
                  <Icon name={isClient ? 'users' : 'partner'} size={15} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Workflow Steps Timeline */}
          {currentVolet ? (
            <div>
              <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '16px' }}>
                Étapes séquentielles du <strong>{currentVolet.type === 'CLIENT' ? 'Volet Client' : `Volet Partenaire (${currentVolet.partenaireNom || ''})`}</strong> :
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {(currentVolet.etapes || []).map((step, sIdx) => {
                  const badge = getStepStatusBadge(step.statut);
                  const isCurrent = step.statut === 'EN_COURS';
                  const isDone = step.statut === 'VALIDEE';
                  const isActionable = isCurrent && !loadingStepId;

                  return (
                    <div
                      key={step.id || sIdx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '16px 20px',
                        borderRadius: '10px',
                        border: isCurrent ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                        background: isCurrent ? '#eff6ff' : (isDone ? '#f8fafc' : '#ffffff'),
                        boxShadow: isCurrent ? '0 4px 12px rgba(59, 130, 246, 0.08)' : 'none'
                      }}
                    >
                      {/* Left: Step Info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: '700',
                            fontSize: '13px',
                            background: isDone ? '#10b981' : (isCurrent ? '#3b82f6' : '#e2e8f0'),
                            color: isDone || isCurrent ? '#ffffff' : '#64748b'
                          }}
                        >
                          {isDone ? '✓' : step.ordre}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ fontSize: '15px', fontWeight: '600', color: '#1e293b' }}>
                              {step.nom}
                            </span>
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: '600',
                                padding: '3px 8px',
                                borderRadius: '12px',
                                background: isDone ? '#dcfce7' : (isCurrent ? '#dbeafe' : '#f1f5f9'),
                                color: isDone ? '#15803d' : (isCurrent ? '#1d4ed8' : '#64748b')
                              }}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>
                            Validateur autorisé : <strong>{step.validateur || step.roleAutorise || 'Entreprise'}</strong>
                            {step.decisionParNom && (
                              <span> • Décidé par : {step.decisionParNom}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div>
                        {isCurrent && (
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => handleDecision(step.id, 'APPROUVER')}
                              disabled={loadingStepId === step.id}
                              style={{
                                padding: '8px 14px',
                                background: '#10b981',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '6px',
                                fontWeight: '600',
                                fontSize: '13px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <Icon name="check" size={14} />
                              <span>{loadingStepId === step.id ? 'Validation...' : 'Valider l\'étape'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDecision(step.id, 'REJETER')}
                              disabled={loadingStepId === step.id}
                              style={{
                                padding: '8px 12px',
                                background: '#fee2e2',
                                color: '#b91c1c',
                                border: '1px solid #fecaca',
                                borderRadius: '6px',
                                fontWeight: '600',
                                fontSize: '13px',
                                cursor: 'pointer'
                              }}
                            >
                              Rejeter
                            </button>
                          </div>
                        )}
                        {isDone && (
                          <span style={{ fontSize: '13px', color: '#10b981', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Icon name="check" size={14} />
                            Validée
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
              Aucun volet configuré pour ce projet.
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="prj-modal-footer">
          <button type="button" className="prj-btn-cancel" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
