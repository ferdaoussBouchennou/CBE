import React from 'react';

export default function MeetingJoinLink({ meeting, children, className, style }) {
  if (!meeting?.lienVisio || (meeting.statut || '').toUpperCase() === 'ANNULEE') return null;

  const isClosed = (meeting.statut || '').toUpperCase() === 'CLOTUREE';
  if (isClosed) {
    return (
      <span className={className} aria-disabled="true" style={{ ...style, color: '#94a3b8', cursor: 'not-allowed', opacity: 0.7 }}>
        {children}
      </span>
    );
  }

  return (
    <a href={meeting.lienVisio} target="_blank" rel="noreferrer" className={className} style={style}>
      {children}
    </a>
  );
}
