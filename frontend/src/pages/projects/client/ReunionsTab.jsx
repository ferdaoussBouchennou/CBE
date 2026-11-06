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
    <div className="client-stack">
      {/* ── Section : À venir ── */}
      <div className="client-card">
        <div className="client-card-head">
          <h3 className="client-card-title">Réunions à venir</h3>
          <span className="client-card-sub">
            {upcomingMeetings.length} planifiée{upcomingMeetings.length > 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <div className="client-chat-empty">Chargement des réunions...</div>
        ) : upcomingMeetings.length === 0 ? (
          <div className="client-chat-empty">Aucune réunion programmée à venir.</div>
        ) : (
          <div className="client-reu-list">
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
                <div key={reu.id} className="client-reu-row">
                  <div className="client-reu-left">
                    <div className="client-reu-icon">
                      <Icon name="calendar" size={18} />
                    </div>
                    <div>
                      <h4 className="client-reu-title">{reu.titre}</h4>
                      <div className="client-reu-meta">
                        {dateStr} {timeStr && `à ${timeStr}`} · {reu.type === 'PRESENTIELLE' ? 'Présentielle' : 'Visio'}
                      </div>
                      {reu.description && (
                        <p className="client-reu-desc">{reu.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="client-reu-actions">
                    {/* Lien visio */}
                    {reu.lienVisio && (
                      <a
                        href={reu.lienVisio}
                        target="_blank"
                        rel="noreferrer"
                        className="client-btn-outline-sky"
                      >
                        <span>Rejoindre visio</span>
                      </a>
                    )}

                    {/* Statut réponse client */}
                    <span
                      className={`client-pill ${
                        myResponse === 'ACCEPTE'
                          ? 'accept'
                          : myResponse === 'REFUSE'
                          ? 'refuse'
                          : 'pending'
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
                        className="client-btn-success"
                      >
                        Accepter
                      </button>
                    )}
                    {!isClosed && myResponse !== 'REFUSE' && (
                      <button
                        type="button"
                        onClick={() => onRespond(reu.id, 'REFUSE')}
                        className="client-btn-outline-danger"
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
      <div className="client-card">
        <div className="client-card-head">
          <h3 className="client-card-title">Réunions passées</h3>
          <span className="client-card-sub">Historique des échanges</span>
        </div>

        {pastMeetings.length === 0 ? (
          <div className="client-chat-empty">Aucune réunion passée pour le moment.</div>
        ) : (
          <div className="client-reu-list">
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
                <div key={reu.id} className="client-step-card">
                  <div className="client-step-head">
                    <div>
                      <h4 className="client-reu-title">{reu.titre}</h4>
                      <span className="client-reu-meta">Date : {dateStr}</span>
                    </div>
                    <span className="client-pill neutral">Clôturée</span>
                  </div>

                  {/* Affichage du compte-rendu s'il existe */}
                  {reu.compteRendu ? (
                    <div className="client-cr-box">
                      <div className="client-cr-title">
                        <Icon name="file" size={13} />
                        <span>Compte rendu de réunion :</span>
                      </div>
                      <p>{reu.compteRendu}</p>
                    </div>
                  ) : (
                    <div className="client-reu-desc" style={{ fontStyle: 'italic' }}>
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
