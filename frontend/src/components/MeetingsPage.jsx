import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import MeetingJoinLink from './MeetingJoinLink';
import MeetingLocationMap from './MeetingLocationMap';
import MeetingMinutesFiles from './MeetingMinutesFiles';
import MeetingResponseActions from './MeetingResponseActions';
import { getEffectiveMeetingStatus, getMeetingEndDate, getMeetingTimeZone, isMeetingClosedOrEnded, parseMeetingDate } from '../utils/meetings';
import './MeetingsPage.css';

function buildCalendarDays(year, month) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPreviousMonth = new Date(year, month, 0).getDate();
  const days = [];
  for (let index = offset - 1; index >= 0; index -= 1) days.push({ day: daysInPreviousMonth - index, otherMonth: true });
  for (let day = 1; day <= daysInMonth; day += 1) days.push({ day, otherMonth: false });
  while (days.length % 7) days.push({ day: days.length - daysInMonth - offset + 1, otherMonth: true });
  return days;
}

function formatDate(meeting, options) {
  const date = parseMeetingDate(meeting.dateDebut, getMeetingTimeZone(meeting));
  return date ? date.toLocaleDateString('fr-FR', { ...options, timeZone: getMeetingTimeZone(meeting) }) : 'Date à confirmer';
}

function formatTime(meeting) {
  const zone = getMeetingTimeZone(meeting);
  const start = parseMeetingDate(meeting.dateDebut, zone);
  const end = meeting.dateFin ? parseMeetingDate(meeting.dateFin, zone) : getMeetingEndDate(meeting);
  if (!start) return 'Horaire à confirmer';
  const fmt = (date) => date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: zone });
  return `${fmt(start)}${end ? ` – ${fmt(end)}` : ''}`;
}

export default function MeetingsPage({ meetings = [], initialLoading = false, currentUserId, onRespond, preferPastWhenNoUpcoming = false }) {
  const [selectedTab, setSelectedTab] = useState('upcoming');
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const tabSelectedByUser = useRef(false);
  const now = new Date();
  const groups = useMemo(() => ({
    upcoming: meetings.filter((meeting) => !isMeetingClosedOrEnded(meeting, now))
      .sort((a, b) => (parseMeetingDate(a.dateDebut, getMeetingTimeZone(a))?.getTime() || 0) - (parseMeetingDate(b.dateDebut, getMeetingTimeZone(b))?.getTime() || 0)),
    past: meetings.filter((meeting) => isMeetingClosedOrEnded(meeting, now))
      .sort((a, b) => (parseMeetingDate(b.dateDebut, getMeetingTimeZone(b))?.getTime() || 0) - (parseMeetingDate(a.dateDebut, getMeetingTimeZone(a))?.getTime() || 0)),
  }), [meetings, now]);
  const activeMeetings = selectedTab === 'upcoming' ? groups.upcoming : groups.past;
  useEffect(() => {
    if (preferPastWhenNoUpcoming && !tabSelectedByUser.current && !initialLoading && groups.upcoming.length === 0 && groups.past.length > 0) {
      setSelectedTab('past');
    }
  }, [groups.upcoming.length, groups.past.length, initialLoading, preferPastWhenNoUpcoming]);
  const calendarDays = useMemo(() => buildCalendarDays(calendarDate.getFullYear(), calendarDate.getMonth()), [calendarDate]);
  const monthLabel = calendarDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const meetingDays = useMemo(() => new Set(meetings.flatMap((meeting) => {
    const date = parseMeetingDate(meeting.dateDebut, getMeetingTimeZone(meeting));
    return date && date.getFullYear() === calendarDate.getFullYear() && date.getMonth() === calendarDate.getMonth()
      ? [date.getDate()] : [];
  })), [meetings, calendarDate]);

  const moveMonth = (increment) => setCalendarDate((current) => new Date(current.getFullYear(), current.getMonth() + increment, 1));

  return (
    <section className="meetings-page" aria-labelledby="meetings-page-title">
      <header className="meetings-page-heading">
        <div className="client-category-tag">CALENDRIER</div>
        <h1 className="client-page-title" id="meetings-page-title">Mes réunions</h1>
        <p>Consultez vos convocations et répondez aux invitations.</p>
      </header>

      <div className="meetings-page-tabs" role="tablist" aria-label="Filtrer les réunions">
        <button type="button" role="tab" aria-selected={selectedTab === 'upcoming'} className={selectedTab === 'upcoming' ? 'active' : ''} onClick={() => { tabSelectedByUser.current = true; setSelectedTab('upcoming'); }}>À venir ({groups.upcoming.length})</button>
        <button type="button" role="tab" aria-selected={selectedTab === 'past'} className={selectedTab === 'past' ? 'active' : ''} onClick={() => { tabSelectedByUser.current = true; setSelectedTab('past'); }}>Passées ({groups.past.length})</button>
      </div>

      <div className="meetings-page-grid">
        <section className="meetings-page-list-panel" aria-labelledby="meetings-list-title">
          <h2 id="meetings-list-title">{selectedTab === 'upcoming' ? 'Réunions à venir' : 'Réunions passées'}</h2>
          <div className="meetings-page-list" aria-live="polite">
            {initialLoading && meetings.length === 0 ? (
              <div className="meetings-page-skeletons" aria-label="Chargement des réunions">
                {[0, 1, 2].map((index) => <div className="meetings-page-skeleton" key={index}><span/><div><i/><i/></div></div>)}
              </div>
            ) : activeMeetings.length === 0 ? (
              <div className="meetings-page-empty"><Icon name="calendar" size={28}/><strong>{selectedTab === 'upcoming' ? 'Aucune réunion à venir' : 'Aucune réunion passée'}</strong></div>
            ) : activeMeetings.map((meeting) => {
              const status = getEffectiveMeetingStatus(meeting, now);
              const participant = (meeting.participants || []).find((item) => String(item.userId) === String(currentUserId));
              const response = meeting.maReponse || participant?.reponse || null;
              const pending = status === 'PLANIFIEE' && (!response || response === 'EN_ATTENTE');
              const inPerson = ['PRESENTIEL', 'PRESENTIELLE'].includes((meeting.type || '').toUpperCase());
              const canRespond = status === 'PLANIFIEE';
              const canJoin = status === 'PLANIFIEE' && !inPerson && Boolean(meeting.lienVisio);
              return (
                <article className="meetings-page-card" key={meeting.id}>
                  <div className="meetings-page-card-top">
                    <div className="meetings-page-date"><strong>{formatDate(meeting, { day: 'numeric' })}</strong><span>{formatDate(meeting, { month: 'short' }).replace('.', '').toUpperCase()}</span></div>
                    <div className="meetings-page-card-title"><h3>{meeting.titre || 'Réunion'}</h3><p>{formatTime(meeting)} · {inPerson ? 'Présentiel' : 'En ligne'}{meeting.projetNom ? ` · ${meeting.projetNom}` : ''}</p></div>
                    <span className={`meetings-page-status${pending ? ' pending' : ''}`}>{pending ? 'Invitation à confirmer' : status === 'ANNULEE' ? 'Annulée' : status === 'CLOTUREE' ? 'Clôturée' : response === 'ACCEPTE' ? 'Acceptée' : response === 'REFUSE' ? 'Déclinée' : 'Planifiée'}</span>
                  </div>
                  {meeting.motifAnnulation && status === 'ANNULEE' && <p className="meetings-page-note"><strong>Motif d’annulation :</strong> {meeting.motifAnnulation}</p>}
                  {meeting.description && <p className="meetings-page-description">{meeting.description}</p>}
                  {inPerson ? (
                    <div className="meetings-page-place"><strong>Lieu :</strong> {[meeting.lieuNom, meeting.lieuAdresse, meeting.lieuVille, meeting.lieuComplement].filter(Boolean).join(' · ') || 'Lieu à confirmer'}
                      <details className="meeting-card-map-details"><summary><Icon name="pin" size={16}/><span>Afficher la carte et l’itinéraire</span></summary><MeetingLocationMap address={[meeting.lieuNom, meeting.lieuAdresse, meeting.lieuComplement].filter(Boolean).join(', ')} city={meeting.lieuVille || ''} latitude={meeting.lieuLatitude} longitude={meeting.lieuLongitude} showActions /></details>
                    </div>
                  ) : null}
                  {meeting.compteRendu && <div className="meetings-page-minutes"><Icon name="file" size={14}/><strong>Compte rendu</strong><p>{meeting.compteRendu}</p></div>}
                  <div className="meetings-page-card-footer">
                    {canRespond && <MeetingResponseActions meetingId={meeting.id} response={response || 'EN_ATTENTE'} onRespond={onRespond}/>}
                    {canJoin && <MeetingJoinLink meeting={meeting} className="meetings-page-join">Rejoindre</MeetingJoinLink>}
                  </div>
                  <MeetingMinutesFiles meetingId={meeting.id} canUpload={status !== 'ANNULEE' && String(meeting.auteurId) === String(currentUserId)}/>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="meetings-page-calendar" aria-label="Calendrier mensuel des réunions">
          <div className="meetings-page-calendar-header">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="Mois précédent">‹</button>
            <h2>{monthLabel}</h2>
            <button type="button" onClick={() => moveMonth(1)} aria-label="Mois suivant">›</button>
          </div>
          <div className="meetings-page-weekdays">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div>
          <div className="meetings-page-days">
            {calendarDays.map((cell, index) => {
              const isToday = !cell.otherMonth && cell.day === now.getDate() && calendarDate.getMonth() === now.getMonth() && calendarDate.getFullYear() === now.getFullYear();
              const hasMeeting = !cell.otherMonth && meetingDays.has(cell.day);
              return <span className={`meetings-page-day${cell.otherMonth ? ' other-month' : ''}${isToday ? ' today' : ''}`} key={`${calendarDate.getFullYear()}-${calendarDate.getMonth()}-${index}`}>
                {cell.day}{hasMeeting && <i className="meetings-page-dot" aria-label="Réunion planifiée"/>}
              </span>;
            })}
          </div>
          <div className="meetings-page-legend"><span><i className="meetings-page-dot"/>Réunion planifiée</span><span><i className="meetings-page-today-dot"/>Aujourd’hui</span></div>
        </aside>
      </div>
    </section>
  );
}
