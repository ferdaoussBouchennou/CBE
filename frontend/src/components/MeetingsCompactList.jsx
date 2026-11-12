import { useMemo, useState } from 'react';
import Icon from './Icon';
import MeetingJoinLink from './MeetingJoinLink';
import MeetingResponseActions from './MeetingResponseActions';
import MeetingLocationMap from './MeetingLocationMap';
import MeetingMinutesFiles from './MeetingMinutesFiles';
import { getEffectiveMeetingStatus, getMeetingEndDate, getMeetingTimeZone, parseMeetingDate } from '../utils/meetings';
import './MeetingsCompactList.css';

function startDate(meeting) {
  return parseMeetingDate(meeting?.dateDebut, getMeetingTimeZone(meeting));
}

function isOngoing(meeting, now) {
  const start = startDate(meeting);
  const end = getMeetingEndDate(meeting);
  const status = (meeting?.statut || '').toUpperCase();
  return status !== 'ANNULEE' && start && start <= now && end && end > now;
}

function stateFor(meeting, now) {
  const status = getEffectiveMeetingStatus(meeting, now);
  if (status === 'ANNULEE') return { label: 'Annulée', tone: 'cancelled', icon: 'xCircle' };
  const end = getMeetingEndDate(meeting);
  if ((status === 'CLOTUREE' && (!end || end <= now)) || (end && end <= now)) return { label: 'Clôturée', tone: 'closed', icon: 'checkCircle' };
  if (isOngoing(meeting, now)) return { label: 'En cours', tone: 'ongoing', icon: 'clock' };
  return { label: 'Planifiée', tone: 'planned', icon: 'clock' };
}

function shortMonth(date, timeZone) {
  return date.toLocaleDateString('fr-FR', { month: 'short', timeZone }).replace('.', '').toUpperCase();
}

function meetingTime(meeting) {
  const start = startDate(meeting);
  const end = getMeetingEndDate(meeting);
  if (!start) return 'Date à confirmer';
  const fmt = (value) => value.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: getMeetingTimeZone(meeting) });
  const duration = end ? Math.max(0, Math.round((end - start) / 60000)) : 0;
  return `${fmt(start)} → ${end ? fmt(end) : '—'} · ${duration} min`;
}

export default function MeetingsCompactList({ meetings = [], loading = false, currentUserId, onRespond, readOnly = false }) {
  const [activeFilter, setActiveFilter] = useState(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);
  const now = new Date();

  const groups = useMemo(() => {
    const all = [...meetings].sort((a, b) => (startDate(a)?.getTime() || 0) - (startDate(b)?.getTime() || 0));
    const upcoming = all.filter((meeting) => {
      const status = (meeting.statut || '').toUpperCase();
      const end = getMeetingEndDate(meeting);
      return status !== 'ANNULEE' && end && end > now;
    });
    const past = all.filter((meeting) => !upcoming.some((item) => String(item.id) === String(meeting.id)))
      .sort((a, b) => (startDate(b)?.getTime() || 0) - (startDate(a)?.getTime() || 0));
    upcoming.sort((a, b) => Number(isOngoing(b, now)) - Number(isOngoing(a, now)) || (startDate(a)?.getTime() || 0) - (startDate(b)?.getTime() || 0));
    return { all, upcoming, past };
  }, [meetings, now]);

  const nextMeeting = groups.upcoming[0] || null;
  const selectedFilter = activeFilter || (groups.upcoming.length ? 'UPCOMING' : groups.past.length ? 'PAST' : 'UPCOMING');
  const baseList = selectedFilter === 'ALL' ? groups.all : selectedFilter === 'PAST' ? groups.past : groups.upcoming;
  const visible = baseList.filter((meeting) => {
    if (search && !(meeting.titre || '').toLocaleLowerCase().includes(search.toLocaleLowerCase())) return false;
    const online = !['PRESENTIEL', 'PRESENTIELLE'].includes((meeting.type || '').toUpperCase());
    if (typeFilter === 'ONLINE' && !online) return false;
    if (typeFilter === 'PRESENTIEL' && online) return false;
    return true;
  });

  const renderMeeting = (meeting) => {
    const start = startDate(meeting);
    const status = stateFor(meeting, now);
    const online = !['PRESENTIEL', 'PRESENTIELLE'].includes((meeting.type || '').toUpperCase());
    const upcoming = status.tone === 'planned' || status.tone === 'ongoing';
    const expanded = String(expandedId) === String(meeting.id);
    const me = (meeting.participants || []).find((participant) => String(participant.userId) === String(currentUserId));
    const response = me?.reponse || meeting.maReponse;
    const responsePending = Boolean(me) && (!response || response === 'EN_ATTENTE');
    const showPendingInProgress = responsePending && status.tone === 'ongoing';
    const cardStatus = showPendingInProgress
      ? { label: 'Invitation à confirmer', tone: 'pending', icon: 'clock' }
      : status;
    const canRespond = !readOnly && getEffectiveMeetingStatus(meeting, now) === 'PLANIFIEE';
    return (
      <article key={meeting.id} className={`meeting-compact-card ${status.tone}`}>
        <div className="meeting-compact-main" onClick={() => setExpandedId(expanded ? null : meeting.id)} role="button" tabIndex={0}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setExpandedId(expanded ? null : meeting.id); } }}
          aria-expanded={expanded}>
          <div className="meeting-compact-date">{start ? <><strong>{start.toLocaleDateString('fr-FR', { day: 'numeric', timeZone: getMeetingTimeZone(meeting) })}</strong><span>{shortMonth(start, getMeetingTimeZone(meeting))}</span></> : <Icon name="calendar" size={20} />}</div>
          <div className="meeting-compact-info">
            <h3>{meeting.titre || 'Réunion'}</h3>
          <div className="meeting-compact-subline"><Icon name={online ? 'video' : 'pin'} size={14} /><span>{meetingTime(meeting)} · {online ? 'En ligne' : 'Présentiel'}{showPendingInProgress ? ' · Réunion en cours selon l’horaire' : ''}</span></div>
          </div>
          <span className={`meeting-status-badge ${cardStatus.tone}`}><Icon name={cardStatus.icon} size={14} />{cardStatus.label}</span>
          <div className="meeting-compact-actions" onClick={(event) => event.stopPropagation()}>
            {online && upcoming && meeting.lienVisio ? <MeetingJoinLink meeting={meeting} className="meeting-compact-primary">Rejoindre</MeetingJoinLink>
              : status.tone === 'closed' && meeting.compteRendu ? <button type="button" className="meeting-compact-secondary" onClick={() => setExpandedId(expanded ? null : meeting.id)}>Voir le compte rendu</button>
                : <button type="button" className="meeting-compact-secondary" onClick={() => setExpandedId(expanded ? null : meeting.id)}>Détails</button>}
          </div>
        </div>
        {canRespond && <div className="meeting-compact-rsvp" onClick={(event) => event.stopPropagation()}>
          {response && !showPendingInProgress ? <><span className={`client-pill ${response === 'ACCEPTE' ? 'accept' : response === 'REFUSE' ? 'refuse' : 'pending'}`}>
            {response === 'ACCEPTE' ? 'Vous avez accepté' : response === 'REFUSE' ? 'Vous avez décliné' : 'Réponse attendue'}
          </span>{response === 'REFUSE' && <span className="meeting-refusal-note">{me?.motifRefus || meeting.motifRefus}</span>}</> : null}
          <MeetingResponseActions meetingId={meeting.id} response={response || 'EN_ATTENTE'} onRespond={onRespond} />
        </div>}
        {meeting.statut === 'ANNULEE' && meeting.motifAnnulation && <p className="meeting-compact-cancel-reason"><strong>Motif d’annulation :</strong> {meeting.motifAnnulation}</p>}
        {expanded && <div className="meeting-compact-details">
          <div><strong>Organisé par</strong><span>{meeting.auteurNom || '—'}</span></div>
          <div><strong>Participants</strong><span>{(meeting.participants || []).length}</span></div>
          {!online && <div className="meeting-compact-detail-wide"><strong>Lieu</strong><span>{[meeting.lieuNom, meeting.lieuAdresse, meeting.lieuVille, meeting.lieuComplement].filter(Boolean).join(' · ') || 'Lieu à confirmer'}</span><details className="meeting-card-map-details"><summary><Icon name="pin" size={16}/><span>Afficher la carte et l’itinéraire</span></summary><MeetingLocationMap address={[meeting.lieuNom, meeting.lieuAdresse, meeting.lieuComplement].filter(Boolean).join(', ')} city={meeting.lieuVille || ''} latitude={meeting.lieuLatitude} longitude={meeting.lieuLongitude} showActions /></details></div>}
          {meeting.description && <div className="meeting-compact-detail-wide"><strong>Ordre du jour</strong><span>{meeting.description}</span></div>}
          {meeting.compteRendu && <div className="meeting-compact-detail-wide"><strong>Compte rendu</strong><span>{meeting.compteRendu}</span></div>}
          <div className="meeting-compact-detail-wide"><MeetingMinutesFiles meetingId={meeting.id} canUpload={!readOnly && meeting.statut !== 'ANNULEE' && String(meeting.auteurId) === String(currentUserId)} /></div>
        </div>}
      </article>
    );
  };

  const start = nextMeeting && startDate(nextMeeting);
  const nextStatus = nextMeeting && stateFor(nextMeeting, now);
  const countdownMinutes = start ? Math.max(0, Math.ceil((start - now) / 60000)) : 0;
  const countdown = countdownMinutes >= 60 ? `dans ${Math.floor(countdownMinutes / 60)} h${countdownMinutes % 60 ? ` ${countdownMinutes % 60} min` : ''}` : `dans ${countdownMinutes} min`;

  return (
    <div className="meetings-compact-list">
      {nextMeeting && <section className={`meeting-next-card ${nextStatus.tone}`}>
        <div className="meeting-next-copy"><span className="meeting-next-eyebrow">{nextStatus.tone === 'ongoing' ? 'En cours' : 'Prochaine réunion'}</span>
          <strong>{nextMeeting.titre}</strong><span>{start?.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: getMeetingTimeZone(nextMeeting) })} · {meetingTime(nextMeeting)}</span>
          {nextStatus.tone === 'ongoing' && (() => {
            const currentParticipant = (nextMeeting.participants || []).find((participant) => String(participant.userId) === String(currentUserId));
            const currentResponse = currentParticipant?.reponse || nextMeeting.maReponse;
            return currentParticipant && (!currentResponse || currentResponse === 'EN_ATTENTE')
              ? <span className="meeting-next-rsvp-pending">Votre invitation attend encore votre réponse.</span>
              : null;
          })()}
          {nextStatus.tone !== 'ongoing' && <span className="meeting-next-countdown">{countdown}</span>}
        </div>
        {!['PRESENTIEL', 'PRESENTIELLE'].includes((nextMeeting.type || '').toUpperCase()) && nextMeeting.lienVisio
          ? <MeetingJoinLink meeting={nextMeeting} className="meeting-compact-primary">Rejoindre</MeetingJoinLink>
          : <span className="meeting-next-location">{[nextMeeting.lieuNom, nextMeeting.lieuAdresse, nextMeeting.lieuVille].filter(Boolean).join(' · ')}</span>}
      </section>}

      <div className="meeting-compact-toolbar">
        <div className="meeting-compact-tabs">
          {[['ALL', 'Toutes', groups.all.length], ['UPCOMING', 'À venir', groups.upcoming.length], ['PAST', 'Passées', groups.past.length]].map(([key, label, count]) => (
            <button key={key} type="button" className={selectedFilter === key ? 'active' : ''} onClick={() => setActiveFilter(key)}>{label} ({count})</button>
          ))}
        </div>
        <div className="meeting-compact-filters"><input type="search" placeholder="Rechercher un titre" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Rechercher une réunion" />
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filtrer par format">
            <option value="ALL">Tous les formats</option><option value="ONLINE">En ligne</option><option value="PRESENTIEL">Présentiel</option>
          </select>
        </div>
      </div>
      {loading ? <div className="meeting-compact-empty"><span className="client-loading-spinner" />Chargement des réunions…</div>
        : visible.length ? <div className="meeting-compact-items">{visible.map(renderMeeting)}</div>
          : <div className="meeting-compact-empty"><Icon name="calendar" size={20} /><strong>{search || typeFilter !== 'ALL' ? 'Aucun résultat' : selectedFilter === 'PAST' ? 'Aucune réunion passée' : selectedFilter === 'ALL' ? 'Aucune réunion' : 'Aucune réunion à venir'}</strong></div>}
    </div>
  );
}
