const DEFAULT_MEETING_TIME_ZONE = 'Africa/Casablanca';

export function getMeetingTimeZone(meeting) {
  return meeting?.timeZone || DEFAULT_MEETING_TIME_ZONE;
}

// The API serializes Java LocalDateTime values without an offset. Interpret
// those wall-clock values in the meeting's IANA zone, not in the PC's zone.
export function parseMeetingDate(value, timeZone = DEFAULT_MEETING_TIME_ZONE) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/);
  if (!match) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const [, year, month, day, hour, minute, second = '0', fraction = '0'] = match;
  const millis = Number(fraction.padEnd(3, '0'));
  const wallClockAsUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second), millis);
  let instant = wallClockAsUtc;

  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZone || DEFAULT_MEETING_TIME_ZONE,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    for (let i = 0; i < 4; i += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map((part) => [part.type, part.value]));
      const representedWallClock = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
      const offset = representedWallClock - Math.floor(instant / 1000) * 1000;
      const adjusted = wallClockAsUtc - offset;
      if (adjusted === instant) break;
      instant = adjusted;
    }
  } catch {
    // An invalid saved zone should not prevent meetings from appearing.
  }
  return new Date(instant);
}

export function getMeetingEndDate(meeting) {
  const zone = getMeetingTimeZone(meeting);
  const end = meeting?.dateFin ? parseMeetingDate(meeting.dateFin, zone) : null;
  if (end) return end;

  const start = meeting?.dateDebut ? parseMeetingDate(meeting.dateDebut, zone) : null;
  if (!start || Number.isNaN(start.getTime())) return null;
  return new Date(start.getTime() + 60 * 60 * 1000);
}

export function isMeetingClosedOrEnded(meeting, now = new Date()) {
  const status = getEffectiveMeetingStatus(meeting, now);
  return status === 'ANNULEE' || status === 'CLOTUREE';
}

export function getEffectiveMeetingStatus(meeting, now = new Date()) {
  const storedStatus = (meeting?.statut || '').toUpperCase();
  if (storedStatus === 'ANNULEE') return 'ANNULEE';
  const end = getMeetingEndDate(meeting);
  if (end) return end <= now ? 'CLOTUREE' : 'PLANIFIEE';
  return storedStatus || 'PLANIFIEE';
}

export function isMeetingPlanned(meeting, now = new Date()) {
  if (getEffectiveMeetingStatus(meeting, now) !== 'PLANIFIEE') return false;
  const start = meeting?.dateDebut
    ? parseMeetingDate(meeting.dateDebut, getMeetingTimeZone(meeting))
    : null;
  return start ? start > now : true;
}
