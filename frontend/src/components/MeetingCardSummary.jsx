import React from 'react';
import Icon from './Icon';
import MeetingJoinLink from './MeetingJoinLink';
import MeetingLocationMap from './MeetingLocationMap';
import { getMeetingEndDate, isMeetingClosedOrEnded } from '../utils/meetings';
import './MeetingCardSummary.css';

export default function MeetingCardSummary({ meeting, isEnterprise = false, inProgress = false, showProject = false, children }) {
  const start = meeting?.dateDebut ? new Date(meeting.dateDebut) : null;
  const end = getMeetingEndDate(meeting);
  const status = (meeting?.statut || 'PLANIFIEE').toUpperCase();
  const cancelled = status === 'ANNULEE';
  const closed = isMeetingClosedOrEnded(meeting);
  const online = !['PRESENTIEL', 'PRESENTIELLE'].includes((meeting?.type || '').toUpperCase());
  const statusLabel = cancelled ? 'Annulée' : closed ? 'Clôturée' : inProgress ? 'En cours' : 'Planifiée';
  const statusStyle = cancelled ? 'cancelled' : closed ? 'closed' : inProgress ? 'ongoing' : 'planned';
  const dateLabel = start
    ? `${start.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} → ${end?.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) || '—'}`
    : 'Date à confirmer';
  const duration = start && end ? Math.max(0, Math.round((end - start) / 60000)) : null;
  const participants = (meeting?.participants || []).length;

  return (
    <div className="meeting-card-summary">
      <div className="meeting-card-summary-head">
        <h3>{meeting?.titre || 'Réunion'}</h3>
        <span className={`meeting-status-badge ${statusStyle}`}>
          <Icon name={cancelled ? 'xCircle' : closed ? 'checkCircle' : 'clock'} size={14} />
          {statusLabel}
        </span>
      </div>
      <div className="meeting-card-date"><Icon name="calendar" size={16} /><strong>{dateLabel}</strong>{duration !== null && <span>{duration} min</span>}</div>
      <div className="meeting-card-meta">
        <span className="meeting-type-badge"><Icon name={online ? 'video' : 'pin'} size={14} />{online ? 'En ligne' : 'Présentiel'}</span>
        {isEnterprise && meeting?.voletType && <span className={`meeting-scope-badge ${(meeting.voletType || '').toUpperCase() === 'PARTENAIRE' ? 'partner' : 'client'}`}>{(meeting.voletType || '').toUpperCase() === 'PARTENAIRE' ? 'Volet Partenaire' : 'Volet Client'}</span>}
        {meeting?.auteurNom && <span>Organisé par <strong>{meeting.auteurNom}</strong></span>}
        {participants > 0 && <span>{participants} participant{participants > 1 ? 's' : ''}</span>}
        {showProject && meeting?.projetNom && <span>Projet <strong>{meeting.projetNom}</strong></span>}
      </div>
      {online ? (
        !cancelled && meeting?.lienVisio && (
          <MeetingJoinLink meeting={meeting} className="meeting-card-join">
            <Icon name="video" size={15} /> <span>Rejoindre la réunion</span>
          </MeetingJoinLink>
        )
      ) : (
        <div className="meeting-card-location"><Icon name="pin" size={15} />
          <span>{[meeting?.lieuNom, meeting?.lieuAdresse, meeting?.lieuVille, meeting?.lieuComplement].filter(Boolean).join(' · ') || 'Lieu à confirmer'}</span>
        </div>
      )}
      {!online && <details className="meeting-card-map-details"><summary><Icon name="pin" size={16}/><span>Afficher la carte et l’itinéraire</span></summary><MeetingLocationMap address={[meeting?.lieuNom, meeting?.lieuAdresse, meeting?.lieuComplement].filter(Boolean).join(', ')} city={meeting?.lieuVille || ''} latitude={meeting?.lieuLatitude} longitude={meeting?.lieuLongitude} showActions /></details>}
      {cancelled && meeting?.motifAnnulation && <p className="meeting-cancellation-note"><strong>Motif d’annulation :</strong> {meeting.motifAnnulation}</p>}
      {children}
    </div>
  );
}
