// src/pages/projects/client/ReunionsTab.jsx
import React from 'react';
import Icon from '../../../components/Icon';
import MeetingResponseActions from '../../../components/MeetingResponseActions';
import MeetingJoinLink from '../../../components/MeetingJoinLink';
import { isMeetingClosedOrEnded } from '../../../utils/meetings';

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
    if (isMeetingClosedOrEnded(m, now)) {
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

              const isPresential = reu.type === 'PRESENTIEL' || reu.type === 'PRESENTIELLE';
              const typeLabel = isPresential ? 'Présentiel' : 'En ligne';

              return (
                <div key={reu.id} className="client-reu-row">
                  <div className="client-reu-left">
                    <div className="client-reu-icon">
                      <Icon name="calendar" size={18} />
                    </div>
                    <div>
                      <h4 className="client-reu-title">{reu.titre}</h4>
                      <div className="client-reu-meta">
                        {dateStr} {timeStr && `à ${timeStr}`} · <span style={{ fontWeight: 600 }}>{typeLabel}</span>
                      </div>
                      {reu.description && (
                        <p className="client-reu-desc">{reu.description}</p>
                      )}
                      {isPresential && reu.lieuNom && (
                        <div style={{ marginTop: '5px', fontSize: '12px', color: '#475569' }}>
                          <strong>Lieu :</strong> {reu.lieuNom} – {reu.lieuAdresse}, {reu.lieuVille} {reu.lieuComplement && `(${reu.lieuComplement})`}
                        </div>
                      )}
                      {reu.compteRendu && (
                        <div className="client-cr-box" style={{ marginTop: '8px' }}>
                          <div className="client-cr-title">
                            <Icon name="file" size={13} />
                            <span>Compte rendu :</span>
                          </div>
                          <p>{reu.compteRendu}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="client-reu-actions">
                    {/* Lien visio */}
                    {!isPresential && reu.lienVisio && reu.statut !== 'ANNULEE' && (
                      <MeetingJoinLink meeting={reu} className="client-btn-outline-sky">
                        <span>Rejoindre la visio</span>
                      </MeetingJoinLink>
                    )}

                    <span className={`client-pill ${myResponse === 'ACCEPTE' ? 'accept' : myResponse === 'REFUSE' ? 'refuse' : 'pending'}`}>
                      {myResponse === 'ACCEPTE' ? 'Votre réponse : acceptée' : myResponse === 'REFUSE' ? 'Votre réponse : déclinée' : 'Réponse attendue'}
                    </span>
                    {myResponse === 'REFUSE' && (
                      <p className="meeting-refusal-note"><strong>Votre motif :</strong> {me?.motifRefus || 'Motif non renseigné.'}</p>
                    )}
                    {!isClosed && (
                      <MeetingResponseActions meetingId={reu.id} response={myResponse || 'EN_ATTENTE'} onRespond={onRespond} />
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

              const isPresential = reu.type === 'PRESENTIEL' || reu.type === 'PRESENTIELLE';
              const typeLabel = isPresential ? 'Présentiel' : 'En ligne';
              const me = (reu.participants || []).find((p) => String(p.userId) === String(currentUserId));

              return (
                <div key={reu.id} className="client-step-card">
                  <div className="client-step-head">
                    <div>
                      <h4 className="client-reu-title">{reu.titre}</h4>
                      <span className="client-reu-meta">
                        Date : {dateStr} · <span style={{ fontWeight: 600 }}>{typeLabel}</span>
                      </span>
                      {isPresential && reu.lieuNom && (
                        <div style={{ marginTop: '4px', fontSize: '12px', color: '#475569' }}>
                          <strong>Lieu :</strong> {reu.lieuNom} – {reu.lieuAdresse}, {reu.lieuVille} {reu.lieuComplement && `(${reu.lieuComplement})`}
                        </div>
                      )}
                      {!isPresential && reu.lienVisio && reu.statut !== 'ANNULEE' && (
                        <div style={{ marginTop: '4px', fontSize: '12px' }}>
                          <MeetingJoinLink meeting={reu} style={{ color: '#0284c7', textDecoration: 'none', fontWeight: 500 }}>
                            Lien visio : {reu.lienVisio}
                          </MeetingJoinLink>
                        </div>
                      )}
                    </div>
                    <span className="client-pill neutral">
                      {reu.statut === 'ANNULEE' ? 'Réunion annulée' : reu.statut === 'CLOTUREE' ? 'Clôturée' : 'Terminée'}
                    </span>
                  </div>

                  {reu.statut === 'ANNULEE' && (
                    <div className="meeting-cancellation-note"><strong>Motif d’annulation :</strong> {reu.motifAnnulation || 'Motif non renseigné.'}</div>
                  )}
                  {me?.reponse === 'REFUSE' && (
                    <p className="meeting-refusal-note"><strong>Votre motif :</strong> {me.motifRefus || 'Motif non renseigné.'}</p>
                  )}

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
