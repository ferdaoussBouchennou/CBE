import React from 'react';
import MeetingsCompactList from '../../../components/MeetingsCompactList';

export default function ReunionsTab({ meetings = [], loading = false, isClosed, currentUserId, onRespond }) {
  return (
    <div className="client-card client-project-reunions-card">
      <div className="client-card-head">
        <h3 className="client-card-title">Réunions du projet</h3>
        <span className="client-card-sub">{meetings.length} réunion{meetings.length > 1 ? 's' : ''}</span>
      </div>
      <MeetingsCompactList
        meetings={meetings}
        loading={loading}
        currentUserId={currentUserId}
        onRespond={onRespond}
        readOnly={isClosed}
      />
    </div>
  );
}
