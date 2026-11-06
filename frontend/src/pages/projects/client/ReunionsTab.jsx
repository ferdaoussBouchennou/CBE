// src/pages/projects/client/ReunionsTab.jsx
import React from 'react';
import Icon from '../../../components/Icon';

export default function ReunionsTab({
  meetings = [],
  loading = false,
  isClosed,
  currentUserId,
  onRespond,
}) {
  const now = new Date();

  // Séparation À venir / Passées
  const upcomingMeetings = [];
  const pastMeetings = [];

  meetings.forEach((m) => {
    const d = m.dateDebut ? new Date(m.dateDebut) : null;
    if (d && d < now) {
      pastMeetings.push(m);
    } else {
      upcomingMeetings.push(m);
    }
  });

  return (
    <div className="space-y-6">
      {/* ── Section : À venir ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 className="text-sm font-bold text-slate-900 m-0">Réunions à venir</h3>
          <span className="text-xs text-slate-500 font-medium">
            {upcomingMeetings.length} planifiée{upcomingMeetings.length > 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-slate-400">Chargement des réunions...</div>
        ) : upcomingMeetings.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Aucune réunion programmée à venir.
          </div>
        ) : (
          <div className="space-y-3">
            {upcomingMeetings.map((reu) => {
              const d = reu.dateDebut ? new Date(reu.dateDebut) : null;
              const dateStr = d
                ? d.toLocaleDateString('fr-FR', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : 'Date non définie';
              const timeStr = d
                ? `${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                : '';

              const me = (reu.participants || []).find(
                (p) => String(p.userId) === String(currentUserId)
              );
              const myResponse = me?.reponse || reu.maReponse;

              return (
                <div
                  key={reu.id}
                  className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center flex-shrink-0">
                      <Icon name="calendar" size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 m-0">{reu.titre}</h4>
                      <div className="text-xs text-slate-600 mt-1">
                        📅 {dateStr} {timeStr && `à ${timeStr}`} · {reu.type === 'PRESENTIELLE' ? 'Présentielle' : 'Visio'}
                      </div>
                      {reu.description && (
                        <p className="text-xs text-slate-500 mt-1 mb-0">{reu.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {/* Lien visio */}
                    {reu.lienVisio && (
                      <a
                        href={reu.lienVisio}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-sky-300 text-sky-700 hover:bg-sky-50 transition-colors flex items-center gap-1"
                      >
                        <Icon name="link" size={12} />
                        <span>Rejoindre visio</span>
                      </a>
                    )}

                    {/* Statut réponse client */}
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                        myResponse === 'ACCEPTE'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : myResponse === 'REFUSE'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {myResponse === 'ACCEPTE'
                        ? '✓ Acceptée'
                        : myResponse === 'REFUSE'
                        ? '✕ Déclinée'
                        : '• En attente de réponse'}
                    </span>

                    {/* Boutons Accepter / Décliner */}
                    {!isClosed && myResponse !== 'ACCEPTE' && (
                      <button
                        type="button"
                        onClick={() => onRespond(reu.id, 'ACCEPTE')}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors"
                      >
                        Accepter
                      </button>
                    )}
                    {!isClosed && myResponse !== 'REFUSE' && (
                      <button
                        type="button"
                        onClick={() => onRespond(reu.id, 'REFUSE')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 transition-colors"
                      >
                        Décliner
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Section : Passées & Compte-rendu ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 className="text-sm font-bold text-slate-900 m-0">Réunions passées</h3>
          <span className="text-xs text-slate-400 font-medium">Historique des échanges</span>
        </div>

        {pastMeetings.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Aucune réunion passée pour le moment.
          </div>
        ) : (
          <div className="space-y-4">
            {pastMeetings.map((reu) => {
              const d = reu.dateDebut ? new Date(reu.dateDebut) : null;
              const dateStr = d
                ? d.toLocaleDateString('fr-FR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'Date passée';

              return (
                <div
                  key={reu.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 m-0">{reu.titre}</h4>
                      <span className="text-xs text-slate-500">Date : {dateStr}</span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded self-start sm:self-auto">
                      Clôturée
                    </span>
                  </div>

                  {/* Affichage du compte-rendu s'il existe */}
                  {reu.compteRendu ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 mt-2">
                      <div className="font-bold text-slate-900 mb-1 flex items-center gap-1.5">
                        <Icon name="file" size={13} />
                        <span>Compte rendu de réunion :</span>
                      </div>
                      <p className="m-0 whitespace-pre-wrap leading-relaxed">{reu.compteRendu}</p>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic">
                      Aucun compte rendu rédigé pour cette réunion.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
