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
  const messages = controlled ? suppliedMessages : localMessages;
  const [localLoading, setLoading] = useState(false);
  const loading = controlled ? suppliedLoading : localLoading;
  const [content, setContent] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const bodyRef = useRef(null);
  const [showLatest, setShowLatest] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const nearBottomRef = useRef(true);

  const fetchMessages = useCallback(async () => {
    if (controlled || !voletId) return;
    try {
      setLoading(true);
      setError('');
      const res = await api.get(isParticipant
        ? `/messages/projet/${projetId}`
        : `/messages/entreprise/volet/${voletId}`);
      setLocalMessages(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de charger la conversation.');
      setLocalMessages([]);
    } finally {
      setLoading(false);
    }
  }, [controlled, isParticipant, projetId, voletId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    if (bodyRef.current && nearBottomRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    setShowLatest(!nearBottomRef.current && messages.length > 0);
  }, [messages]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
      if (onSend) {
        nearBottomRef.current = true;
        setShowLatest(false);
        await onSend(content.trim());
        setContent('');
        return;
      }
      if (!content.trim() && !file) {
      setError('Saisissez un message ou joignez une pièce.');
      return;
    }
    try {
      setSending(true);
      setError('');
      let contenu = content.trim();
      if (file) {
        // Pièce jointe optionnelle rattachée au volet (réutilise le module documents).
        const form = new FormData();
        form.append('file', file);
        if (projetId) form.append('projetId', String(projetId));
        form.append('voletId', String(voletId));
        await api.post('/documents/upload', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        contenu = `${contenu ? `${contenu}\n` : ''}Pièce jointe : ${file.name}`;
      }
      await api.post(isParticipant
        ? `/messages/projet/${projetId}`
        : `/messages/entreprise/volet/${voletId}`, { contenu });
      setContent('');
      setFile(null);
      await fetchMessages();
      if (onChanged) onChanged();
    } catch (err) {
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

      {!isAdmin && <div className="msg-panel-input">
        {closed ? (
          <div className="msg-panel-empty msg-panel-closed">
            Ce projet est clôturé. Le fil de messages est en lecture seule.
          </div>
        ) : (
          <form className="msg-composer" onSubmit={handleSubmit}>
            <div className="msg-composer-field">
              <textarea
                rows={Math.max(1, Math.min(6, content.split('\n').length))}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Écrivez votre message..."
              />
              <div className="msg-composer-attach">
                <label className="msg-attach-label">
                  <Icon name="file" size={14} />
                  <span>{file ? file.name : 'Joindre une pièce (optionnel)'}</span>
                  <input
                    type="file"
                    hidden
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
                {file && (
                  <button type="button" className="msg-attach-clear" onClick={() => setFile(null)}>
                    Retirer
                  </button>
                )}
              </div>
            </div>
            <button
              type="submit"
              className="msg-btn-send"
              disabled={sending || (!content.trim() && !file)}
            >
              <Icon name="send" size={14} />
              <span>{sending ? '…' : 'Envoyer'}</span>
            </button>
          </form>
        )}
      </div>}
    </div>
  );
}
