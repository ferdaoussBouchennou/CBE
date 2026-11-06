// src/pages/projects/client/TachesTab.jsx
import React, { useState } from 'react';
import Icon from '../../../components/Icon';

const STATUT_LABELS = {
  A_FAIRE: 'À faire',
  EN_COURS: 'En cours',
  EN_ATTENTE_VALIDATION: 'En attente de validation',
  TERMINEE: 'Terminée',
};

export default function TachesTab({
  tasks = [],
  isClosed,
  currentUserId,
  onUpdateStatus,
  onAddComment,
  onAttachFile,
  onError,
}) {
  const [filter, setFilter] = useState('TOUTES'); // TOUTES, A_FAIRE, EN_RETARD, TERMINEES
  const [commentingTaskId, setCommentingTaskId] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [commentFile, setCommentFile] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);

  const reportError = (message) => {
    if (onError) onError(message);
    else console.error(message);
  };

  // Statistiques
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.statut === 'TERMINEE').length;

  const todayStr = new Date().toISOString().slice(0, 10);

  // Filtrage
  const filteredTasks = tasks.filter((t) => {
    if (filter === 'TERMINEES') return t.statut === 'TERMINEE';
    if (filter === 'A_FAIRE') return t.statut === 'A_FAIRE' || t.statut === 'EN_COURS';
    if (filter === 'EN_RETARD') {
      return t.statut !== 'TERMINEE' && t.dateEcheance && t.dateEcheance < todayStr;
    }
    return true;
  });

  const handleCommentSubmit = async (taskId) => {
    if (!commentText.trim() && !commentFile) return;
    try {
      setSubmittingComment(true);
      if (commentText.trim() && onAddComment) {
        await onAddComment(taskId, commentText.trim());
      }
      if (commentFile && onAttachFile) {
        await onAttachFile(taskId, commentFile);
      }
      setCommentText('');
      setCommentFile(null);
      setCommentingTaskId(null);
    } catch (err) {
      reportError(
        err?.response?.data?.error ||
          'Erreur lors de l’envoi du commentaire / pièce jointe.'
      );
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <div className="client-stack">
      {/* ── En-tête : Carte n/N tâches terminées & Filtres ── */}
      <div className="client-card client-detail-head">
        <div className="client-card-head-titles">
          <div className="client-card-icon">
            {completedTasks}/{totalTasks}
          </div>
          <div>
            <h3 className="client-card-title">Tâches confiées</h3>
            <p className="client-card-sub">
              {completedTasks} sur {totalTasks} tâche{totalTasks > 1 ? 's' : ''} terminée{completedTasks > 1 ? 's' : ''}
            </p>
          </div>
        </div>

        {/* Filtres : Toutes / À faire / En retard / Terminées */}
        <div className="client-task-filters">
          {[
            { id: 'TOUTES', label: 'Toutes' },
            { id: 'A_FAIRE', label: 'À faire' },
            { id: 'EN_RETARD', label: 'En retard' },
            { id: 'TERMINEES', label: 'Terminées' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`client-task-filter ${filter === f.id ? 'active' : ''}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Liste des tâches (pas de bouton + Ajouter) ── */}
      {filteredTasks.length === 0 ? (
        <div className="client-card client-chat-empty">
          <div className="client-card-icon" style={{ margin: '0 auto 12px' }}>
            <Icon name="check" size={22} />
          </div>
          <h4 className="client-card-title">
            {tasks.length === 0
              ? 'Aucune tâche ne vous est confiée pour le moment.'
              : 'Aucune tâche ne correspond au filtre sélectionné.'}
          </h4>
          <p className="client-card-sub" style={{ maxWidth: '420px', margin: '6px auto 0' }}>
            {tasks.length === 0
              ? 'Votre interlocuteur créera les actions requises au fur et à mesure de l’avancement.'
              : 'Modifiez le filtre ci-dessus pour afficher l’ensemble des tâches.'}
          </p>
        </div>
      ) : (
        <div className="client-task-list">
          {filteredTasks.map((task) => {
            const isDone = task.statut === 'TERMINEE';
            const isLate = !isDone && task.dateEcheance && task.dateEcheance < todayStr;
            const isCommenting = commentingTaskId === task.id;
            // Une tâche est « mienne » si je suis son responsable (comparaison par id).
            const isMine =
              currentUserId != null &&
              task.responsableId != null &&
              String(task.responsableId) === String(currentUserId);

            return (
              <div key={task.id} className="client-task-card">
                <div className="client-task-row">
                  <div className="client-task-main">
                    <div className="client-task-title-row">
                      <h4 className={`client-task-title ${isDone ? 'done' : ''}`}>
                        {task.titre}
                      </h4>
                      {isLate && <span className="client-badge-late">En retard</span>}
                    </div>
                    {task.description && (
                      <p className="client-task-desc">{task.description}</p>
                    )}
                    <div className="client-task-meta">
                      <span>Échéance : {task.dateEcheance || 'Non définie'}</span>
                      {task.auteurNom && <span>· Confiée par {task.auteurNom}</span>}
                      {task.priorite && <span className={`client-task-priority ${String(task.priorite).toLowerCase()}`}>{task.priorite}</span>}
                    </div>
                  </div>

                  {/* Actions client : Modifier Statut (select si la tâche m'est assignée) & Commenter */}
                  <div className="client-task-actions">
                    {isMine && !isClosed ? (
                      <select
                        value={task.statut || 'A_FAIRE'}
                        onChange={(e) => onUpdateStatus(task.id, e.target.value, task.statut)}
                        className={`client-status-select ${
                          isDone ? 'done' : task.statut === 'EN_COURS' ? 'ongoing' : ''
                        }`}
                        aria-label="Statut de la tâche"
                      >
                        <option value="A_FAIRE">À faire</option>
                        <option value="EN_COURS">En cours</option>
                        <option value="TERMINEE">Terminée</option>
                      </select>
                    ) : (
                      <span
                        className={`client-status-pill ${
                          isDone ? 'encours' : task.statut === 'EN_COURS' ? 'planifie' : 'cloture'
                        }`}
                        title={
                          isMine
                            ? 'Projet clôturé : modification impossible'
                            : 'Seul le responsable peut modifier le statut'
                        }
                      >
                        {STATUT_LABELS[task.statut] || 'À faire'}
                      </span>
                    )}

                    {!isClosed && (
                      <button
                        type="button"
                        onClick={() => setCommentingTaskId(isCommenting ? null : task.id)}
                        className="client-btn-secondary client-btn-sm"
                        title="Commenter ou joindre un fichier"
                      >
                        <Icon name="message" size={13} />
                        <span>Commenter</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* ── Formulaire de commentaire / pièce jointe ── */}
                {isCommenting && !isClosed && (
                  <div className="client-comment-box">
                    <label className="client-form-label">
                      Ajouter un commentaire ou une précision
                    </label>
                    <textarea
                      rows={2}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Votre commentaire sur cette tâche..."
                      className="client-form-textarea"
                      style={{ minHeight: '60px' }}
                    />
                    <div className="client-comment-actions">
                      <div className="client-file-wrap">
                        <label className="client-file-label">
                          <Icon name="upload" size={12} />
                          <span>{commentFile ? commentFile.name : 'Joindre un fichier'}</span>
                          <input
                            type="file"
                            className="client-hidden-input"
                            onChange={(e) => setCommentFile(e.target.files?.[0] || null)}
                          />
                        </label>
                        {commentFile && (
                          <button
                            type="button"
                            onClick={() => setCommentFile(null)}
                            className="client-file-remove"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <div className="client-step-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setCommentingTaskId(null);
                            setCommentText('');
                            setCommentFile(null);
                          }}
                          className="client-btn-ghost"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          disabled={submittingComment || (!commentText.trim() && !commentFile)}
                          onClick={() => handleCommentSubmit(task.id)}
                          className="client-btn-primary client-btn-sm"
                        >
                          {submittingComment ? 'Publication...' : 'Publier'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
