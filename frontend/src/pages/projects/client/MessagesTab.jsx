// src/pages/projects/client/MessagesTab.jsx
import React, { useState } from 'react';
import Icon from '../../../components/Icon';

export default function MessagesTab({
  messages = [],
  loading = false,
  isClosed,
  currentUserId,
  onSendMessage,
}) {
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || sending) return;
    try {
      setSending(true);
      await onSendMessage(content.trim());
      setContent('');
    } catch (err) {
      alert('Impossible d’envoyer le message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="client-chat">
      {/* ── En-tête fil de discussion ── */}
      <div className="client-chat-head">
        <div className="client-chat-head-titles">
          <div className="client-chat-head-icon">
            <Icon name="message" size={16} />
          </div>
          <div>
            <h3 className="client-chat-title">Fil de discussion avec l'entreprise</h3>
            <p className="client-chat-sub">Communication asynchrone sécurisée</p>
          </div>
        </div>
        <div className="client-chat-count">
          {messages.length} message{messages.length > 1 ? 's' : ''}
        </div>
      </div>

      {/* ── Zone des messages ── */}
      <div className="client-chat-body">
        {loading ? (
          <div className="client-chat-empty">Chargement des messages...</div>
        ) : messages.length === 0 ? (
          <div className="client-chat-empty">
            <div className="client-chat-head-icon" style={{ margin: '0 auto 10px' }}>
              <Icon name="message" size={18} />
            </div>
            <p style={{ margin: 0 }}>Aucun message dans ce fil pour l'instant.</p>
            <p style={{ margin: '4px 0 0', fontSize: '11.5px' }}>
              Posez une question ou partagez une information directement ci-dessous.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isMe = String(m.auteurId) === String(currentUserId);
            const dateStr = m.createdAt
              ? new Date(m.createdAt).toLocaleString('fr-FR', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';

            return (
              <div key={m.id} className={`client-chat-row ${isMe ? 'me' : 'other'}`}>
                <div className="client-chat-author">
                  <strong>{isMe ? 'Vous' : m.auteurNom || 'Entreprise CBE'}</strong>
                  <span>· {dateStr}</span>
                </div>

                <div className={`client-chat-bubble ${isMe ? 'me' : 'other'}`}>
                  <p>{m.contenu}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Champ de réponse en bas (non modifiable après publication) ── */}
      <div className="client-chat-input">
        {isClosed ? (
          <div className="client-chat-empty" style={{ padding: '8px 0', width: '100%' }}>
            Ce projet est clôturé. Le fil de messages est en lecture seule.
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', flex: 1 }}
          >
            <textarea
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Écrivez votre message à l'entreprise..."
              className="client-form-textarea"
            />
            <button
              type="submit"
              disabled={sending || !content.trim()}
              className="client-btn-primary"
            >
              <Icon name="send" size={14} />
              <span>{sending ? '...' : 'Envoyer'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
