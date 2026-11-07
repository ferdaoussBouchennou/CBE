// src/api/managers.js
import api from './axios';

/** Liste tous les managers avec filtres optionnels */
export const fetchManagers = (search = '', actif = null) => {
  const params = {};
  if (search) params.search = search;
  if (actif !== null) params.actif = actif;
  return api.get('/managers', { params });
};

/** Récupère un manager par ID */
export const fetchManagerById = (id) => api.get(`/managers/${id}`);

/** Crée un nouveau manager */
export const createManager = (data) => api.post('/managers', data);

/** Met à jour les infos d'un manager */
export const updateManager = (id, data) => api.put(`/managers/${id}`, data);

/** Change le statut actif/inactif */
export const toggleManagerStatus = (id, actif) =>
  api.patch(`/managers/${id}/status`, { actif });

/** Réinitialise le mot de passe */
export const resetManagerPassword = (id) =>
  api.post(`/managers/${id}/reset-password`);
export const resendManagerInvitation = (id) => api.post(`/managers/${id}/resend-invitation`);
export const cancelManagerInvitation = (id) => api.delete(`/managers/${id}/invitation`);

/** Supprime ou désactive un manager */
export const deleteManager = (id) => api.delete(`/managers/${id}`);
