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
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm flex flex-col h-[600px] overflow-hidden">
      {/* ── En-tête fil de discussion ── */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-xs">
            <Icon name="chat" size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 m-0">Fil de discussion avec l'entreprise</h3>
            <p className="text-[11px] text-slate-500 m-0">Communication asynchrone sécurisée</p>
          </div>
        </div>
        <div className="text-[11px] text-slate-400">
          {messages.length} message{messages.length > 1 ? 's' : ''}
        </div>
      </div>

      {/* ── Zone des messages ── */}
      <div className="flex-1 p-5 overflow-y-auto space-y-4 bg-slate-50/20">
        {loading ? (
          <div className="text-center py-12 text-xs text-slate-400">
            Chargement des messages...
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-16 text-slate-400 space-y-2">
            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Icon name="chat" size={18} />
            </div>
            <p className="text-xs">Aucun message dans ce fil pour l'instant.</p>
            <p className="text-[11px] text-slate-400">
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
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-600">
                    {isMe ? 'Vous' : m.auteurNom || 'Entreprise CBE'}
                  </span>
                  <span>· {dateStr}</span>
                </div>

                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-sm ${
                    isMe
                      ? 'bg-sky-600 text-white rounded-br-none'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none'
                  }`}
                >
                  <p className="m-0 whitespace-pre-wrap">{m.contenu}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Champ de réponse en bas (non modifiable après publication) ── */}
      <div className="p-4 border-t border-slate-200 bg-white">
        {isClosed ? (
          <div className="text-center py-2 text-xs text-slate-400 italic">
            Ce projet est clôturé. Le fil de messages est en lecture seule.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex gap-2.5 items-end">
            <textarea
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Écrivez votre message à l'entreprise..."
              className="flex-1 text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none bg-slate-50/50"
            />
            <button
              type="submit"
              disabled={sending || !content.trim()}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white transition-colors disabled:opacity-50 flex items-center gap-1.5 h-[46px] shadow-sm"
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
