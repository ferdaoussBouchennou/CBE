// src/pages/projects/client/AvancementTab.jsx
import React from 'react';
import Icon from '../../../components/Icon';

export default function AvancementTab({
  project,
  globalProgress,
  clientName,
  interlocuteurName,
  fmtDate,
  nextStep,
  nextDeadlineDate,
  dDay,
  dMonth,
  steps,
  pendingValidationsCount,
  pendingTasksCount,
  isClosed,
  onOpenDecision,
  onRequestEvolution,
}) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (globalProgress / 100) * circumference;

  return (
    <div className="client-stack">
      {/* ── Bandeau Actions prioritaires ── */}
      <div className="client-priority-banner">
        <div className="client-priority-left">
          <div className="client-priority-icon">
            <Icon name="check" size={20} />
          </div>
          <div>
            <div className="client-priority-title">Actions prioritaires à traiter</div>
            <div className="client-priority-sub">
              {pendingValidationsCount} validation{pendingValidationsCount > 1 ? 's' : ''} et {pendingTasksCount} tâche{pendingTasksCount > 1 ? 's' : ''} en attente sur ce projet.
            </div>
          </div>
        </div>

        {onRequestEvolution && (
          <button type="button" onClick={onRequestEvolution} className="client-link">
            Demander une évolution sur ce projet &rarr;
          </button>
        )}
      </div>

      {/* ── Ligne 1 : 3 Cartes ── */}
      <div className="client-grid-3">
        {/* Carte 1 : Progression */}
        <div className="client-card client-progress-card">
          <div className="client-progress-ring">
            <svg viewBox="0 0 130 130" style={{ transform: 'rotate(-90deg)' }}>
              <circle
                cx="65"
                cy="65"
                r={radius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="10"
              />
              <circle
                cx="65"
                cy="65"
                r={radius}
                fill="none"
                stroke="#0284c7"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                style={{ transition: 'stroke-dashoffset 0.8s ease' }}
              />
            </svg>
            <div className="client-progress-center">
              <span className="client-progress-value">{globalProgress}%</span>
              <div className="client-progress-label">Progression</div>
            </div>
          </div>
          <span className="client-progress-caption">Avancement global du projet</span>
        </div>

        {/* Carte 2 : Informations */}
        <div className="client-card client-info-card">
          <div className="client-card-caption">Informations</div>
          <div className="client-info-list">
            <div className="client-info-row">
              <span className="k">Client</span>
              <span className="v">{clientName || '—'}</span>
            </div>
            <div className="client-info-row">
              <span className="k">Votre interlocuteur</span>
              <span className="v">{interlocuteurName || '—'}</span>
            </div>
            <div className="client-info-row">
              <span className="k">Début</span>
              <span className="v">{fmtDate(project.dateDebut) || 'Non renseigné'}</span>
            </div>
            <div className="client-info-row">
              <span className="k">Échéance</span>
              <span className="v">{fmtDate(project.dateEcheance) || 'Non renseignée'}</span>
            </div>
          </div>
        </div>

        {/* Carte 3 : Prochaine échéance */}
        <div className="client-card client-info-card">
          <div className="client-card-caption" style={{ marginBottom: '8px' }}>
            Prochaine échéance
          </div>
          {nextDeadlineDate ? (
            <div className="client-deadline">
              <div className="client-deadline-box">
                <span className="client-deadline-day">{dDay}</span>
                <span className="client-deadline-month">{dMonth}</span>
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="client-deadline-title">
                  {nextStep ? nextStep.nom : 'Jalon du projet'}
                </div>
                <div className="client-deadline-sub">
                  Échéance prévue pour {clientName}
                </div>
              </div>
            </div>
          ) : (
            <div className="client-deadline-sub" style={{ fontStyle: 'italic' }}>
              Aucune date d'échéance programmée.
            </div>
          )}
          <div className="client-card-footnote">
            {isClosed ? 'Projet clôturé' : 'Calendrier opérationnel suivi par votre interlocuteur'}
          </div>
        </div>
      </div>

      {/* ── Ligne 2 : Étapes du projet (Timeline Verticale) ── */}
      <div className="client-card">
        <div className="client-card-head">
          <div className="client-card-head-titles" style={{ display: 'block' }}>
            <h3 className="client-card-title">Étapes du projet</h3>
            <p className="client-card-sub">
              Visualisez le déroulement chronologique et validez les étapes requises.
            </p>
          </div>
        </div>

        {steps.length === 0 ? (
          <div className="client-chat-empty">Aucune étape définie pour ce projet.</div>
        ) : (
          <div className="client-timeline">
            {steps.map((step, idx) => {
              const isValidee = step.statut === 'VALIDEE';
              const isEnAttente = step.statut === 'EN_COURS' && step.roleAutorise === 'CLIENT';
              const isEnCours = step.statut === 'EN_COURS' && !isEnAttente;
              const isAVenir = step.statut === 'A_VENIR' || (!isValidee && !isEnCours && !isEnAttente);

              let badgeText = 'À venir';
              let badgeClass = 'upcoming';
              if (isValidee) {
                badgeText = 'Validée';
                badgeClass = 'validated';
              } else if (isEnAttente) {
                badgeText = 'En attente de votre validation';
                badgeClass = 'pending';
              } else if (isEnCours) {
                badgeText = 'En cours';
                badgeClass = 'ongoing';
              }

              const dotClass = isValidee
                ? 'validated'
                : isEnAttente
                ? 'pending'
                : isEnCours
                ? 'ongoing'
                : '';

              return (
                <div key={step.id || idx} className="client-timeline-item">
                  {/* Point sur la timeline */}
                  <div className={`client-timeline-dot ${dotClass}`}>
                    {isValidee ? '✓' : idx + 1}
                  </div>

                  <div className={`client-step-card ${isEnAttente ? 'pending' : ''}`}>
                    <div className="client-step-head">
                      <div>
                        <div className="client-step-title-row">
                          <span className="client-step-title">{step.nom}</span>
                          <span className={`client-step-badge ${badgeClass}`}>{badgeText}</span>
                        </div>
                        <div className="client-step-desc">
                          {step.conditionsPassage || step.description || 'Étape opérationnelle'}
                        </div>
                        {step.decisionParNom && isValidee && (
                          <div className="client-step-validated-by">
                            Validée par {step.decisionParNom} {step.decisionAt ? `le ${fmtDate(step.decisionAt)}` : ''}
                          </div>
                        )}
                      </div>

                      {/* Boutons d'action Valider / Refuser si en attente et non clôturé */}
                      {isEnAttente && !isClosed && (
                        <div className="client-step-actions">
                          <button
                            type="button"
                            onClick={() => onOpenDecision(step, 'APPROUVER')}
                            className="client-btn-primary client-btn-sm"
                          >
                            <Icon name="check" size={13} />
                            <span>Valider</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDecision(step, 'REJETER')}
                            className="client-btn-outline-danger"
                          >
                            <span>Refuser</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
