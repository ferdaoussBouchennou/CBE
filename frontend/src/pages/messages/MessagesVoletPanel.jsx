// src/pages/messages/MessagesVoletPanel.jsx
import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './MessagesEntreprisePage.css';

/**
 * Fil de discussion d'un volet (un fil par volet et par projet).
 * Réutilisé par la page Messages de l'entreprise et l'onglet Messages du détail projet.
 * Le backend marque automatiquement le fil comme lu à l'ouverture.
 */
export default function MessagesVoletPanel({
  projetId,
  voletId,
  currentUserId,
  isClosed = false,
  isAdmin = false,
  isParticipant = false,
  title = 'Fil de discussion',
  subtitle = 'Communication asynchrone',
  onChanged,
  messages: suppliedMessages,
  loading: suppliedLoading = false,
  onSend,
  onEdit,
  onDelete,
  isClosed: closed = isClosed,
}) {
  const controlled = Array.isArray(suppliedMessages);
  const [localMessages, setLocalMessages] = useState([]);
  const localMessagesRef = useRef(localMessages);
  useEffect(() => { localMessagesRef.current = localMessages; }, [localMessages]);
  const messages = controlled ? suppliedMessages : localMessages;
  const [localLoading, setLoading] = useState(false);
  const loading = controlled ? suppliedLoading : localLoading;
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const bodyRef = useRef(null);
  const [showLatest, setShowLatest] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const nearBottomRef = useRef(true);
  const pollingRef = useRef(false);

  const fetchMessages = useCallback(async (incremental = false) => {
    if (controlled || !voletId) return;
    if (incremental && pollingRef.current) return;
    if (incremental) pollingRef.current = true;
    try {
      if (!incremental) setLoading(true);
      setError('');
      const afterId = incremental ? Math.max(0, ...localMessagesRef.current.filter((m) => Number.isFinite(Number(m.id))).map((m) => Number(m.id))) : null;
      const res = await api.get(isParticipant ? `/messages/projet/${projetId}` : `/messages/entreprise/volet/${voletId}`, {
        params: { ...(afterId ? { apresId: afterId } : {}), marquerLu: document.visibilityState === 'visible' },
      });
      const fetched = Array.isArray(res.data) ? res.data : [];
      if (!incremental) setLocalMessages(fetched);
      else setLocalMessages((previous) => {
        const ids = new Set(previous.map((m) => String(m.id)));
        return [...previous, ...fetched.filter((m) => !ids.has(String(m.id)))];
      });
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de charger la conversation.');
      if (!incremental) setLocalMessages([]);
    } finally {
      if (incremental) pollingRef.current = false;
      setLoading(false);
    }
  }, [controlled, isParticipant, projetId, voletId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    if (controlled) return undefined;
    const poll = () => { if (document.visibilityState === 'visible') fetchMessages(true); };
    const timer = window.setInterval(poll, 5000);
    const onVisibility = () => { if (document.visibilityState === 'visible') fetchMessages(true); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [controlled, fetchMessages]);

  useEffect(() => {
    if (bodyRef.current && nearBottomRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    setShowLatest(!nearBottomRef.current && messages.length > 0);
  }, [messages]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
      if (onSend) {
        try {
          setSending(true); setError('');
          nearBottomRef.current = true; setShowLatest(false);
          await onSend(content.trim()); setContent('');
        } catch (err) { setError(err.response?.data?.error || "Impossible d'envoyer le message."); }
        finally { setSending(false); }
        return;
      }
      if (!content.trim()) {
      setError('Saisissez un message.');
      return;
    }
    let temporaryId = null;
    try {
      setSending(true);
      setError('');
      const contenu = content.trim();
      temporaryId = `pending-${Date.now()}`;
      setLocalMessages((previous) => [...previous, {
        id: temporaryId, contenu, auteurId: currentUserId, auteurNom: 'Vous', createdAt: new Date().toISOString(),
      }]);
      const response = await api.post(isParticipant
        ? `/messages/projet/${projetId}`
        : `/messages/entreprise/volet/${voletId}`, { contenu });
      setLocalMessages((previous) => {
        const withoutPending = previous.filter((message) => message.id !== temporaryId);
        return withoutPending.some((message) => String(message.id) === String(response.data.id))
          ? withoutPending : [...withoutPending, response.data];
      });
      setContent('');
      await fetchMessages();
      if (onChanged) onChanged();
    } catch (err) {
      if (temporaryId) setLocalMessages((previous) => previous.filter((message) => message.id !== temporaryId));
      setError(err.response?.data?.error || "Impossible d'envoyer le message.");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId) => {
    try {
      if (onDelete) {
        await onDelete(messageId);
        return;
      }
      const motif = '';
      await api.delete(`/messages/${messageId}`, {
        ...(isAdmin && motif.trim() ? { data: { motif: motif.trim() } } : {}),
      });
      await fetchMessages();
      if (onChanged) onChanged();
    } catch (err) {
      notifyError(err.response?.data?.error || 'Impossible de supprimer le message.');
    }
  };

  const notifyError = (message) => {
    setError(message);
    window.setTimeout(() => setError(''), 4500);
  };

  const handleEdit = async (messageId) => {
    if (!editContent.trim()) return;
    try {
      if (onEdit) await onEdit(messageId, editContent.trim());
      else await api.put(`/messages/${messageId}`, { contenu: editContent.trim() });
      setEditingId(null);
      setEditContent('');
      await fetchMessages();
      if (onChanged) onChanged();
    } catch (err) {
      notifyError(err.response?.data?.error || 'Impossible de modifier le message.');
    }
  };

  return (
    <div className={`msg-panel${controlled ? ' msg-panel-client' : ''}`}>
      <div className="msg-panel-head">
        <div className="msg-panel-head-titles">
          <div className="msg-panel-head-icon">
            <Icon name="message" size={16} />
          </div>
          <div>
            <h3 className="msg-panel-title">{title}</h3>
            <p className="msg-panel-sub">{subtitle}</p>
          </div>
        </div>
        <div className="msg-panel-count">
          {messages.length} message{messages.length > 1 ? 's' : ''}
        </div>
      </div>

      {error && <div className="msg-panel-error msg-toast-error" role="alert">{error}</div>}
      {isAdmin && (
        <div className="msg-readonly-banner" role="status">Lecture seule — l’administrateur peut supprimer un message pour modération.</div>
      )}

      <div className="msg-panel-body" ref={bodyRef} onScroll={(e) => {
        const node = e.currentTarget;
        nearBottomRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
        setShowLatest(!nearBottomRef.current);
      }}>
        {loading ? (
          <div className="msg-panel-empty">Chargement des messages...</div>
        ) : messages.length === 0 ? (
          <div className="msg-panel-empty">
            <div className="msg-panel-head-icon msg-empty-icon">
              <Icon name="message" size={18} />
            </div>
            <p>Aucun message dans ce fil pour l'instant.</p>
          </div>
        ) : (
          messages.map((m) => {
            const isMe = String(m.auteurId) === String(currentUserId);
            const dateStr = m.createdAt
              ? new Date(m.createdAt).toLocaleString('fr-FR', {
                  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                })
              : '';
            return (
              <div key={m.id} className={`msg-row ${isMe ? 'me' : 'other'}`}>
                <div className="msg-row-author">
                  <strong>{isMe ? 'Vous' : m.auteurNom || 'Interlocuteur'}</strong>
                  <span>· {dateStr}</span>
                  {m.editedAt && !m.supprime && <span className="msg-edited-badge">Modifié</span>}
                  {!m.supprime && !isClosed && !isAdmin && isMe && (
                    <button
                      type="button"
                      className="msg-row-action msg-actions-desktop"
                      onClick={() => { setEditingId(m.id); setEditContent(m.contenu || ''); }}
                    >
                      <Icon name="editMessage" size={13} /> Modifier
                    </button>
                  )}
                  {!m.supprime && !isClosed && (isMe || isAdmin) && (
                    <button
                      type="button"
                      className="msg-row-delete msg-actions-desktop"
                      title="Supprimer le message"
                      aria-label="Supprimer le message"
                      onClick={() => setDeleteTarget(m.id)}
                    >
                      <Icon name="deleteMessage" size={13} /> Supprimer
                    </button>
                  )}
                  {!m.supprime && !isClosed && (isMe || isAdmin) && (
                    <details className="msg-actions-mobile">
                      <summary aria-label="Actions du message">⋯</summary>
                      {!isAdmin && isMe && <button type="button" onClick={() => { setEditingId(m.id); setEditContent(m.contenu || ''); }}>Modifier</button>}
                      <button type="button" onClick={() => setDeleteTarget(m.id)}>Supprimer</button>
                    </details>
                  )}
                </div>
                <div className={`msg-bubble ${isMe ? 'me' : 'other'}`}>
                  {editingId === m.id ? (
                    <div className="msg-edit-inline">
                      <textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={3} onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); handleEdit(m.id); }
                        if (event.key === 'Escape') { setEditingId(null); setEditContent(''); }
                      }} />
                      <button type="button" onClick={() => handleEdit(m.id)} disabled={!editContent.trim()}>Enregistrer</button>
                      <button type="button" onClick={() => setEditingId(null)}>Annuler</button>
                    </div>
                  ) : <p>{m.supprime ? 'Message supprimé' : m.contenu}</p>}
                </div>
              </div>
            );
          })
        )}
      </div>

      {showLatest && <button type="button" className="msg-latest-button" onClick={() => {
        if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
        nearBottomRef.current = true;
        setShowLatest(false);
      }}>Nouveaux messages ↓</button>}

      {deleteTarget != null && <div className="msg-confirm-backdrop" role="presentation" onClick={() => setDeleteTarget(null)}>
        <section className="msg-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="msg-delete-title" onClick={(event) => event.stopPropagation()}>
          <h3 id="msg-delete-title">Supprimer ce message ?</h3>
          <p>Cette action sera conservée dans le journal d’audit.</p>
          <div className="msg-confirm-actions">
            <button type="button" onClick={() => setDeleteTarget(null)}>Annuler</button>
            <button type="button" className="msg-confirm-danger" onClick={async () => {
              const id = deleteTarget;
              setDeleteTarget(null);
              await handleDelete(id);
            }}>Supprimer</button>
          </div>
        </section>
      </div>}

      <div className="msg-panel-input">
        {!isAdmin && (closed ? (
          <div className="msg-panel-empty msg-panel-closed">Ce projet est clôturé. Le fil de messages est en lecture seule.</div>
        ) : (
          <form className="msg-composer" onSubmit={handleSubmit}>
            <div className="msg-composer-field"><textarea rows={Math.max(1, Math.min(6, content.split('\n').length))} value={content} onChange={(e) => setContent(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.currentTarget.form?.requestSubmit()}}} placeholder="Écrivez votre message..." /><span className="msg-character-count">{content.length} caractères</span></div>
            <button type="submit" className="msg-btn-send" disabled={sending || !content.trim()}><Icon name="send" size={14} /><span>{sending ? 'Envoi…' : 'Envoyer'}</span></button>
          </form>
        ))}
      </div>
    </div>
  );
}
