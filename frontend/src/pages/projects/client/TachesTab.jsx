// src/pages/projects/client/TachesTab.jsx
import React, { useState } from 'react';
import Icon from '../../../components/Icon';

export default function TachesTab({
  tasks = [],
  isClosed,
  onUpdateStatus,
  onAddComment,
  onAttachFile,
}) {
  const [filter, setFilter] = useState('TOUTES'); // TOUTES, A_FAIRE, EN_RETARD, TERMINEES
  const [commentingTaskId, setCommentingTaskId] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [commentFile, setCommentFile] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);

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
      alert('Erreur lors de l’envoi du commentaire / pièce jointe.');
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── En-tête : Carte n/N tâches terminées & Filtres ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 font-bold text-lg">
            {completedTasks}/{totalTasks}
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 m-0">Tâches confiées</h3>
            <p className="text-xs text-slate-500 m-0 mt-0.5">
              {completedTasks} sur {totalTasks} tâche{totalTasks > 1 ? 's' : ''} terminée{completedTasks > 1 ? 's' : ''}
            </p>
          </div>
        </div>

        {/* Filtres : Toutes / À faire / En retard / Terminées */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-medium">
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
              className={`px-3 py-1.5 rounded-md transition-all ${
                filter === f.id
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Liste des tâches (pas de bouton + Ajouter) ── */}
      {filteredTasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-sm">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
            <Icon name="check" size={24} />
          </div>
          <h4 className="text-sm font-bold text-slate-800 m-0">
            {tasks.length === 0
              ? 'Aucune tâche ne vous est confiée pour le moment.'
              : 'Aucune tâche ne correspond au filtre sélectionné.'}
          </h4>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {tasks.length === 0
              ? 'Votre interlocuteur créera les actions requises au fur et à mesure de l’avancement.'
              : 'Modifiez le filtre ci-dessus pour afficher l’ensemble des tâches.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const isDone = task.statut === 'TERMINEE';
            const isLate = !isDone && task.dateEcheance && task.dateEcheance < todayStr;
            const isCommenting = commentingTaskId === task.id;

            return (
              <div
                key={task.id}
                className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-sm hover:border-slate-300 transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2.5">
                      <h4
                        className={`text-sm font-semibold m-0 truncate ${
                          isDone ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {task.titre}
                      </h4>
                      {isLate && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          En retard
                        </span>
                      )}
                    </div>
                    {task.description && (
                      <p className="text-xs text-slate-600 mt-1 mb-0">{task.description}</p>
                    )}
                    <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-2">
                      <span>Échéance : {task.dateEcheance || 'Non définie'}</span>
                      {task.responsableNom && <span>· Responsable : {task.responsableNom}</span>}
                    </div>
                  </div>

                  {/* Actions client : Modifier Statut (Select) & Bouton Commenter */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <select
                      value={task.statut || 'A_FAIRE'}
                      disabled={isClosed}
                      onChange={(e) => onUpdateStatus(task.id, e.target.value)}
                      className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                        isDone
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : task.statut === 'EN_COURS'
                          ? 'bg-sky-50 text-sky-700 border-sky-300'
                          : 'bg-slate-50 text-slate-700 border-slate-300'
                      }`}
                    >
                      <option value="A_FAIRE">À faire</option>
                      <option value="EN_COURS">En cours</option>
                      <option value="TERMINEE">Terminée</option>
                    </select>

                    {!isClosed && (
                      <button
                        type="button"
                        onClick={() => setCommentingTaskId(isCommenting ? null : task.id)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors flex items-center gap-1"
                        title="Commenter ou joindre un fichier"
                      >
                        <Icon name="chat" size={13} />
                        <span>Commenter</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* ── Formulaire de commentaire / pièce jointe ── */}
                {isCommenting && !isClosed && (
                  <div className="mt-4 pt-3 border-t border-slate-100 bg-slate-50/70 p-3 rounded-lg space-y-2.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Ajouter un commentaire ou une précision
                    </label>
                    <textarea
                      rows={2}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Votre commentaire sur cette tâche..."
                      className="w-full text-xs p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label className="cursor-pointer text-[11px] text-slate-600 hover:text-slate-900 flex items-center gap-1 font-medium bg-white px-2 py-1 rounded border border-slate-200">
                          <Icon name="upload" size={12} />
                          <span>{commentFile ? commentFile.name : 'Joindre un fichier'}</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => setCommentFile(e.target.files?.[0] || null)}
                          />
                        </label>
                        {commentFile && (
                          <button
                            type="button"
                            onClick={() => setCommentFile(null)}
                            className="text-slate-400 hover:text-rose-600 text-xs"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setCommentingTaskId(null);
                            setCommentText('');
                            setCommentFile(null);
                          }}
                          className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 bg-transparent"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          disabled={submittingComment || (!commentText.trim() && !commentFile)}
                          onClick={() => handleCommentSubmit(task.id)}
                          className="px-3 py-1 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md shadow-sm disabled:opacity-50"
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
