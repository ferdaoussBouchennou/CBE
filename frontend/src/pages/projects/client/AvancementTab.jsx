// src/pages/projects/client/AvancementTab.jsx
import React from 'react';
import Icon from '../../../components/Icon';
import { getAllowedWorkflowActions } from '../../../utils/workflowActions';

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
  workflowHistory = [],
  pendingValidationsCount,
  pendingTasksCount,
  isClosed,
  onOpenDecision,
  onRequestEvolution,
}) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (globalProgress / 100) * circumference;

  // ── Logique séquentielle : seule la première étape non clôturée est « active ».
  //    Les étapes suivantes sont « À venir » (sans boutons), les précédentes sont
  //    terminées. Une validation client n'est possible que sur l'étape active.
  const CLOSED_STATUTS = ['VALIDEE', 'APPROUVE', 'REFUSEE', 'REFUSE', 'REJETEE'];
  const activeIndex = (steps || []).findIndex(
    (s) => !CLOSED_STATUTS.includes((s.statut || '').toUpperCase())
  );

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
            <svg viewBox="0 0 130 130" className="client-progress-svg">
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
                className="client-progress-ring-arc"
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

        {/* Carte 3 : Échéance du projet */}
        <div className="client-card client-info-card">
          <div className="client-card-caption client-deadline-caption">
            Échéance du projet
          </div>
          {nextDeadlineDate ? (
            <div className="client-deadline">
              <div className="client-deadline-box">
                <span className="client-deadline-day">{dDay}</span>
                <span className="client-deadline-month">{dMonth}</span>
              </div>
              <div className="client-deadline-content">
                <div className="client-deadline-title">
                  {nextStep && nextStep.statut !== 'A_VENIR' ? `Étape en cours · ${nextStep.nom}` : 'Fin prévue'}
                </div>
                <div className="client-deadline-sub">
                  Échéance prévue pour {clientName}
                </div>
              </div>
            </div>
          ) : (
            <div className="client-deadline-sub client-empty-deadline">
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
          <div className="client-card-head-titles client-card-head-stacked">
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
              const statutUp = (step.statut || '').toUpperCase();
              const isValidee = ['VALIDEE', 'APPROUVE'].includes(statutUp);
              const isRefusee = ['REFUSEE', 'REFUSE', 'REJETEE'].includes(statutUp);
              const isRevisionDemandee = statutUp === 'EN_REVISION';

              const roleAut = (step.roleAutorise || '').toUpperCase();
              const valName = (step.validateur || '').toUpperCase();
              const isDouble = roleAut.includes('DOUBLE') || valName.includes('DOUBLE');
              const isClientTarget =
                roleAut.includes('CLIENT') || valName.includes('CLIENT') || isDouble;

              const isCurrent = idx === activeIndex;
              const allowedActions = getAllowedWorkflowActions(step);
              const canApprove = allowedActions.has('APPROUVER');
              const canReject = allowedActions.has('REJETER');
              const canRequestChange = allowedActions.has('DEMANDER_MODIFICATION');

              const clientSigne = Boolean(step.valideParTiers);
              const entrepriseSigne = Boolean(step.valideParEntreprise);

              // Le client ne peut agir que sur l'étape active qui le cible et
              // uniquement s'il n'a pas déjà signé (cas de la double validation).
              const awaitingClientSignature =
                isCurrent && !isClosed && isClientTarget && (!isDouble || !clientSigne)
                && statutUp === 'EN_ATTENTE_VALIDATION'
                && (canApprove || canReject || canRequestChange);
              const awaitingEntreprise =
                isCurrent && isDouble && clientSigne && !entrepriseSigne;

              let badgeText = 'À venir';
              let badgeClass = 'upcoming';
              if (isValidee) {
                badgeText = 'Validée';
                badgeClass = 'validated';
              } else if (isRefusee) {
                badgeText = 'Refusée';
                badgeClass = 'refused';
              } else if (isRevisionDemandee) {
                badgeText = 'Correction demandée';
                badgeClass = 'refused';
              } else if (awaitingClientSignature) {
                badgeText = 'En attente de votre validation';
                badgeClass = 'pending';
              } else if (awaitingEntreprise) {
                badgeText = 'Signé — en attente de validation interne';
                badgeClass = 'ongoing';
              } else if (isCurrent) {
                badgeText = 'En cours';
                badgeClass = 'ongoing';
              }

              const dotClass = isValidee
                ? 'validated'
                : (isRefusee || isRevisionDemandee)
                  ? 'refused'
                  : awaitingClientSignature
                    ? 'pending'
                    : isCurrent
                      ? 'ongoing'
                      : '';

              return (
                <div key={step.id || idx} className="client-timeline-item">
                  {/* Point sur la timeline */}
                  <div className={`client-timeline-dot ${dotClass}`}>
                    {isValidee ? '✓' : isRefusee ? '✕' : idx + 1}
                  </div>

                  <div className={`client-step-card ${awaitingClientSignature ? 'pending' : ''}`}>
                    <div className="client-step-head">
                      <div>
                        <div className="client-step-title-row">
                          <span className="client-step-title">{step.nom}</span>
                          <span className={`client-step-badge ${badgeClass}`}>{badgeText}</span>
                        </div>
                        <div className="client-step-desc">
                          {step.description || 'Étape opérationnelle'}
                        </div>
                        {step.decisionParNom && isValidee && (
                          <div className="client-step-validated-by">
                            Validée par {step.decisionParNom}
                            {step.decisionAt ? ` le ${fmtDate(step.decisionAt)}` : ''}
                          </div>
                        )}
                        {(isRefusee || isRevisionDemandee) && step.decisionCommentaire && (
                          <div className="client-step-refused-note">
                            {isRevisionDemandee ? 'Corrections demandées :' : 'Motif :'} {step.decisionCommentaire}
                          </div>
                        )}
                        {awaitingEntreprise && (
                          <div className="client-step-waiting-note">
                            Votre signature a été enregistrée — en attente de validation interne.
                          </div>
                        )}
                      </div>

                      {/* Boutons d'action Valider / Refuser sur l'étape active */}
                      {awaitingClientSignature && (
                        <div className="client-step-actions">
                          {canApprove && <button
                            type="button"
                            onClick={() => onOpenDecision(step, 'APPROUVER')}
                            className="client-btn-success client-btn-sm"
                          >
                            <Icon name="checkCircle" size={14} />
                            <span>{isDouble ? 'Valider (Signature Client)' : 'Valider'}</span>
                          </button>}
                          {canReject && <button
                            type="button"
                            onClick={() => onOpenDecision(step, 'REFUSER')}
                            className="client-btn-outline-danger client-btn-sm"
                          >
                            <Icon name="xCircle" size={14} />
                            <span>Refuser</span>
                          </button>}
                          {canRequestChange && <button
                            type="button"
                            onClick={() => onOpenDecision(step, 'DEMANDER_MODIFICATION')}
                            className="client-btn-outline-danger client-btn-sm"
                          >
                            <Icon name="refresh" size={14} />
                            <span>Demander une modification</span>
                          </button>}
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

      {workflowHistory.length > 0 && (
        <div className="client-card">
          <div className="client-card-head">
            <div className="client-card-head-titles client-card-head-stacked">
              <h3 className="client-card-title">Historique des workflows</h3>
              <p className="client-card-sub">Consultation en lecture seule des versions précédentes de votre volet.</p>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {workflowHistory.map((workflow) => (
              <details key={workflow.id} className="client-step-card">
                <summary style={{ cursor: 'pointer', padding: '12px 16px', fontWeight: 700 }}>
                  {workflow.nom || 'Workflow'} · {workflow.statut === 'CLOTURE' ? 'Clôturé' : workflow.statut || 'Historique'}
                  {workflow.createdAt && <span style={{ marginLeft: 8, fontWeight: 400, color: '#64748b' }}>Créé le {fmtDate(workflow.createdAt)}</span>}
                </summary>
                {(workflow.etapes || []).length > 0 && (
                  <ol style={{ margin: '0 16px 14px 38px', padding: 0, display: 'grid', gap: 6 }}>
                    {workflow.etapes.map((step, index) => (
                      <li key={step.id || index}>
                        <strong>{step.nom || `Étape ${index + 1}`}</strong>
                        <span style={{ marginLeft: 8, color: '#64748b' }}>{step.statut || 'À venir'}</span>
                        {step.decisionCommentaire && <div className="client-step-desc">{step.decisionCommentaire}</div>}
                      </li>
                    ))}
                  </ol>
                )}
              </details>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
