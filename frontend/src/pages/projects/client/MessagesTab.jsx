import React from 'react';
import MessagesVoletPanel from '../../messages/MessagesVoletPanel';

export default function MessagesTab({
  messages = [], loading = false, isClosed, currentUserId,
  onSendMessage, onEditMessage, onDeleteMessage, showToast,
}) {
  return (
    <MessagesVoletPanel
      currentUserId={currentUserId}
      isParticipant
      title="Fil avec l’entreprise"
      subtitle="Discussion liée à ce projet"
      messages={messages}
      loading={loading}
      isClosed={isClosed}
      onSend={onSendMessage}
      onEdit={onEditMessage}
      onDelete={onDeleteMessage}
      onError={showToast}
    />
  );
}
