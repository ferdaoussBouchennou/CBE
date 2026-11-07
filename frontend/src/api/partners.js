// src/api/partners.js
import api from './axios';

/** Liste tous les partenaires avec filtres optionnels */
export const fetchPartners = (search = '', actif = null) => {
  const params = {};
  if (search) params.search = search;
  if (actif !== null) params.actif = actif;
  return api.get('/partners', { params });
};

/** Récupère un partenaire par ID */
export const fetchPartnerById = (id) => api.get(`/partners/${id}`);

/** Crée un nouveau partenaire */
export const createPartner = (data) => api.post('/partners', data);

/** Met à jour les infos d'un partenaire */
export const updatePartner = (id, data) => api.put(`/partners/${id}`, data);

/** Change le statut actif/inactif */
export const togglePartnerStatus = (id, actif) =>
  api.patch(`/partners/${id}/status`, { actif });

/** Réinitialise le mot de passe */
export const resetPartnerPassword = (id) =>
  api.post(`/partners/${id}/reset-password`);
export const resendPartnerInvitation = (id) => api.post(`/partners/${id}/resend-invitation`);
export const cancelPartnerInvitation = (id) => api.delete(`/partners/${id}/invitation`);
