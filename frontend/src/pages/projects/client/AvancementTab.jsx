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
    <div className="space-y-6">
      {/* ── Bandeau À faire ── */}
      <div className="flex items-center justify-between p-4 bg-amber-50/80 border border-amber-200/90 rounded-xl text-amber-900 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700 flex-shrink-0">
            <Icon name="check" size={18} />
          </div>
          <div>
            <div className="text-sm font-bold">Actions prioritaires à traiter</div>
            <div className="text-xs text-amber-800">
              {pendingValidationsCount > 0
                ? `${pendingValidationsCount} étape${pendingValidationsCount > 1 ? 's' : ''} en attente de votre validation sur ce projet.`
                : 'Aucune validation en attente. Votre projet est à jour.'}
            </div>
          </div>
        </div>

        {onRequestEvolution && (
          <button
            type="button"
            onClick={onRequestEvolution}
            className="text-xs font-semibold text-blue-700 hover:text-blue-900 bg-white hover:bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200 transition-colors"
          >
            Demander une évolution sur ce projet &rarr;
          </button>
        )}
      </div>

      {/* ── Ligne 1 : 3 Cartes ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Carte 1 : Progression */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col items-center justify-center relative min-h-[190px]">
          <div className="relative w-32 h-32 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 130 130">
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
            <div className="absolute text-center">
              <span className="text-2xl font-bold text-slate-800">{globalProgress}%</span>
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                Progression
              </div>
            </div>
          </div>
          <span className="text-xs text-slate-500 mt-2">Avancement global du projet</span>
        </div>

        {/* Carte 2 : Informations */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
            Informations
          </div>
          <div className="space-y-2.5 text-xs text-slate-700">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Client</span>
              <span className="font-semibold text-slate-900">{clientName || '—'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Votre interlocuteur</span>
              <span className="font-semibold text-slate-900">{interlocuteurName || '—'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Début</span>
              <span className="font-medium text-slate-800">{fmtDate(project.dateDebut) || 'Non renseigné'}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Échéance</span>
              <span className="font-medium text-slate-800">{fmtDate(project.dateEcheance) || 'Non renseignée'}</span>
            </div>
          </div>
        </div>

        {/* Carte 3 : Prochaine échéance */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
            Prochaine échéance
          </div>
          {nextDeadlineDate ? (
            <div className="flex items-center gap-4 my-auto">
              <div className="w-16 h-16 rounded-xl bg-sky-50 border border-sky-100 flex flex-col items-center justify-center text-sky-700 flex-shrink-0">
                <span className="text-2xl font-bold leading-none">{dDay}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider mt-0.5">{dMonth}</span>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 truncate">
                  {nextStep ? nextStep.nom : 'Jalon du projet'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Échéance prévue pour {clientName}
                </div>
              </div>
            </div>
          ) : (
            <div className="my-auto text-xs text-slate-400 italic">
              Aucune date d'échéance programmée.
            </div>
          )}
          <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-2">
            {isClosed ? 'Projet clôturé' : 'Calendrier opérationnel suivi par votre interlocuteur'}
          </div>
        </div>
      </div>

      {/* ── Ligne 2 : Étapes du projet (Timeline Verticale) ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 m-0">Étapes du projet</h3>
            <p className="text-xs text-slate-500 m-0 mt-0.5">
              Visualisez le déroulement chronologique et validez les étapes requises.
            </p>
          </div>
        </div>

        {steps.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-400">
            Aucune étape définie pour ce projet.
          </div>
        ) : (
          <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
            {steps.map((step, idx) => {
              const isValidee = ['VALIDEE', 'APPROUVE'].includes((step.statut || '').toUpperCase());
              const isRefusee = ['REFUSEE', 'REFUSE'].includes((step.statut || '').toUpperCase());

              const roleAut = (step.roleAutorise || '').toUpperCase();
              const valName = (step.validateur || '').toUpperCase();
              const isDouble = roleAut.includes('DOUBLE') || valName.includes('DOUBLE');
              const isClientTarget = roleAut.includes('CLIENT') || valName.includes('CLIENT') || isDouble;

              const isWaitingForClient = !isValidee && !isRefusee && isClientTarget && (
                isDouble ? !Boolean(step.valideParTiers) : true
              );

              const isClientSignedWaitingEntreprise = !isValidee && !isRefusee && isDouble && Boolean(step.valideParTiers) && !Boolean(step.valideParEntreprise);
              const isEnCours = !isValidee && !isRefusee && !isWaitingForClient && !isClientSignedWaitingEntreprise;

              let badgeText = 'À venir';
              let badgeColor = 'bg-slate-100 text-slate-600';
              if (isValidee) {
                badgeText = 'Validée';
                badgeColor = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
              } else if (isRefusee) {
                badgeText = 'Refusée';
                badgeColor = 'bg-rose-50 text-rose-700 border border-rose-200';
              } else if (isWaitingForClient) {
                badgeText = isDouble ? 'Double validation · Votre signature requise' : 'En attente de votre validation';
                badgeColor = 'bg-sky-50 text-sky-800 border border-sky-300 font-semibold';
              } else if (isClientSignedWaitingEntreprise) {
                badgeText = 'Votre signature enregistrée · En attente Entreprise';
                badgeColor = 'bg-amber-50 text-amber-800 border border-amber-300 font-semibold';
              } else if (isEnCours) {
                badgeText = (step.statut === 'EN_COURS' || step.statut === 'EN_ATTENTE_VALIDATION') ? 'En cours de traitement' : 'À venir';
                badgeColor = 'bg-slate-100 text-slate-600';
              }

              return (
                <div
                  key={step.id || idx}
                  className={`relative p-4 rounded-xl transition-all ${
                    isWaitingForClient
                      ? 'bg-sky-50/50 border-2 border-sky-500 shadow-sm'
                      : 'bg-white border border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Point sur la timeline */}
                  <div
                    className={`absolute -left-[30px] top-5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border-2 ${
                      isValidee
                        ? 'bg-emerald-500 border-white text-white shadow'
                        : isWaitingForClient
                        ? 'bg-sky-600 border-white text-white ring-4 ring-sky-100'
                        : isClientSignedWaitingEntreprise
                        ? 'bg-amber-500 border-white text-white'
                        : isRefusee
                        ? 'bg-rose-500 border-white text-white'
                        : isEnCours
                        ? 'bg-blue-500 border-white text-white'
                        : 'bg-slate-300 border-white text-white'
                    }`}
                  >
                    {isValidee ? '✓' : idx + 1}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{step.nom}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full ${badgeColor}`}>
                          {badgeText}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {step.conditionsPassage || step.description || 'Étape opérationnelle'}
                      </div>

                      {/* État des signatures si double validation */}
                      {isDouble && (
                        <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px]">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${step.valideParEntreprise ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                            <span>Entreprise CBE :</span>
                            <strong>{step.valideParEntreprise ? 'Validé' : 'En attente'}</strong>
                            {step.entrepriseValidateurNom && <span className="text-slate-500">({step.entrepriseValidateurNom})</span>}
                          </span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${step.valideParTiers ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                            <span>Votre signature Client :</span>
                            <strong>{step.valideParTiers ? 'Validé' : 'En attente'}</strong>
                            {step.tiersValidateurNom && <span className="text-slate-500">({step.tiersValidateurNom})</span>}
                          </span>
                        </div>
                      )}

                      {step.decisionParNom && isValidee && (
                        <div className="text-[11px] text-emerald-600 font-medium mt-1">
                          Validée par {step.decisionParNom} {step.decisionAt ? `le ${fmtDate(step.decisionAt)}` : ''}
                        </div>
                      )}
                    </div>

                    {/* Boutons d'action Valider / Refuser si en attente et non clôturé */}
                    {isWaitingForClient && !isClosed && (
                      <div className="flex items-center gap-2 flex-shrink-0 pt-2 sm:pt-0">
                        <button
                          type="button"
                          onClick={() => onOpenDecision(step, 'APPROUVER')}
                          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 shadow-sm flex items-center gap-1.5 transition-colors"
                        >
                          <Icon name="check" size={13} />
                          <span>{isDouble ? 'Valider (Signature Client)' : 'Valider cette étape'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDecision(step, 'REFUSER')}
                          className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 transition-colors"
                        >
                          <span>Refuser</span>
                        </button>
                      </div>
                    )}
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
