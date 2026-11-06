export function getMeetingEndDate(meeting) {
  const end = meeting?.dateFin ? new Date(meeting.dateFin) : null;
  if (end && !Number.isNaN(end.getTime())) return end;

  const start = meeting?.dateDebut ? new Date(meeting.dateDebut) : null;
  if (!start || Number.isNaN(start.getTime())) return null;
  return new Date(start.getTime() + 60 * 60 * 1000);
}

export function isMeetingClosedOrEnded(meeting, now = new Date()) {
  const status = (meeting?.statut || '').toUpperCase();
  if (status === 'ANNULEE' || status === 'CLOTUREE') return true;
  const end = getMeetingEndDate(meeting);
  return Boolean(end && end <= now);
}
