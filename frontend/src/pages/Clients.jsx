import Navbar from '../components/Navbar';
// src/pages/Clients.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../api/axios';
import Icon from '../components/Icon';
import ProjetsAssociesModal from '../components/ProjetsAssociesModal';
import { Pagination } from '../components/ui';
import './Clients.css';

export default function Clients({ user, onLogout }) {
  const isManager = (user?.profil || '').toUpperCase() === 'MANAGER';
  // ── States ──────────────────────────────────────────────────
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL', 'ACTIVE', 'INACTIVE'
  const [showFilterMenu, setShowFilterMenu] = useState(false);

  // Active row dropdown menu (id of client)
  const [activeMenuId, setActiveMenuId] = useState(null);

  // Projets associés modal
  const [modalProjets, setModalProjets] = useState(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Modal Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [formData, setFormData] = useState({
    raisonSociale: '',
    nom: '',
    prenom: '',
    email: '',
    telephone: ''
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const menuRef = useRef(null);

  // ── Fetch Clients ───────────────────────────────────────────
  const fetchClients = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/clients');
      setClients(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error('Erreur lors de la récupération des clients:', err);
      const msg = err.response?.data?.error || err.message || 'Erreur de connexion au serveur.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  // Close row menu on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ── Toast dispatch helper (disabled) ───────────────────────
  const showToast = () => {};

  // ── Handlers: Open Create / Edit ────────────────────────────
  const handleOpenCreate = () => {
    setEditingClient(null);
    setFormData({
      raisonSociale: '',
      nom: '',
      prenom: '',
      email: '',
      telephone: ''
    });
    setFormError('');
    setIsModalOpen(true);
    setActiveMenuId(null);
  };

  const handleOpenEdit = (client) => {
    setEditingClient(client);
    setFormData({
      raisonSociale: client.raisonSociale || '',
      nom: client.nom || '',
      prenom: client.prenom || '',
      email: client.email || '',
      telephone: client.telephone || ''
    });
    setFormError('');
    setIsModalOpen(true);
    setActiveMenuId(null);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingClient(null);
    setFormError('');
  };

  // ── Submit Form (Create / Edit) ─────────────────────────────
  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.raisonSociale.trim()) {
      setFormError('La raison sociale est obligatoire.');
      return;
    }
    if (!formData.nom.trim()) {
      setFormError('Le nom du contact est obligatoire.');
      return;
    }
    if (!formData.prenom.trim()) {
      setFormError('Le prénom du contact est obligatoire.');
      return;
    }
    if (!formData.email.trim()) {
      setFormError("L'adresse email est obligatoire.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingClient) {
        // PUT /api/clients/{id}
        const payload = {
          raisonSociale: formData.raisonSociale.trim(),
          nom: formData.nom.trim(),
          prenom: formData.prenom.trim(),
          email: formData.email.trim(),
          telephone: formData.telephone.trim()
        };
        const res = await api.put(`/clients/${editingClient.id}`, payload);
        showToast(`Client "${res.data.raisonSociale}" mis à jour avec succès.`);
        handleCloseModal();
        fetchClients();
      } else {
        // POST /api/clients
        const payload = {
          raisonSociale: formData.raisonSociale.trim(),
          nom: formData.nom.trim(),
          prenom: formData.prenom.trim(),
          email: formData.email.trim(),
          telephone: formData.telephone.trim()
        };
        const res = await api.post('/clients', payload);
        handleCloseModal();
        fetchClients();
        showToast(res.data.invitationEnvoyee
          ? `Invitation envoyée à ${res.data.email}.`
          : `Le compte client est créé, mais le serveur mail n'a pas accepté l'invitation. Vérifiez les identifiants SMTP et réessayez depuis « Renvoyer l’invitation ».`);
      }
    } catch (err) {
      console.error('Erreur enregistrement client:', err);
      const msg = err.response?.data?.error || err.response?.data?.message || "Erreur lors de l'enregistrement.";
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Toggle Status ───────────────────────────────────────────
  const handleToggleStatus = async (client) => {
    setActiveMenuId(null);
    try {
      const res = await api.patch(`/clients/${client.id}/toggle-status`);
      const newStatus = res.data.actif ? 'activé' : 'désactivé';
      showToast(`Le compte de "${client.raisonSociale}" a été ${newStatus}.`);
      setClients(prev => prev.map(c => c.id === client.id ? { ...c, actif: res.data.actif } : c));
    } catch (err) {
      console.error('Erreur changement statut:', err);
      const msg = err.response?.data?.error || 'Erreur lors du changement de statut.';
      showToast(msg);
    }
  };

  // ── Reset Password ──────────────────────────────────────────
  const handleResetPassword = async (client) => {
    setActiveMenuId(null);
    if (!window.confirm(`Confirmer la réinitialisation du mot de passe pour "${client.raisonSociale}" ?`)) {
      return;
    }
    try {
      const res = await api.post(`/clients/${client.id}/reset-password`);
      showToast(res.data.invitationEnvoyee ? `Lien de réinitialisation envoyé à ${client.email}.` : 'Le lien a été créé, mais l’email n’a pas pu être envoyé.');
    } catch (err) {
      console.error('Erreur réinitialisation mot de passe:', err);
      const msg = err.response?.data?.error || 'Erreur lors de la réinitialisation.';
      showToast(msg);
    }
  };

  // ── Export CSV ──────────────────────────────────────────────
  const handleExportCSV = () => {
    if (filteredClients.length === 0) {
      showToast('Aucun client à exporter.');
      return;
    }
    const headers = ['ID', 'Code', 'Raison Sociale', 'Contact Nom', 'Contact Prénom', 'Email', 'Téléphone', 'Statut'];
    const rows = filteredClients.map(c => [
      c.id,
      `CLI-${String(c.id).padStart(3, '0')}`,
      `"${c.raisonSociale || ''}"`,
      `"${c.nom || ''}"`,
      `"${c.prenom || ''}"`,
      c.email,
      c.telephone || '',
      c.actif ? 'Actif' : 'Désactivé'
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `CBE_Clients_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Export CSV téléchargé avec succès.');
  };

  // ── Filtered & Searched Clients ─────────────────────────────
  const filteredClients = useMemo(() => {
    return clients.filter(c => {
      // Status filter
      if (statusFilter === 'ACTIVE' && !c.actif) return false;
      if (statusFilter === 'INACTIVE' && c.actif) return false;

      // Search query filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const code = `cli-${String(c.id).padStart(3, '0')}`;
      return (
        (c.raisonSociale && c.raisonSociale.toLowerCase().includes(q)) ||
        (c.nom && c.nom.toLowerCase().includes(q)) ||
        (c.prenom && c.prenom.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.telephone && c.telephone.toLowerCase().includes(q)) ||
        code.includes(q)
      );
    });
  }, [clients, searchQuery, statusFilter]);

  // Helper Initials
  const getInitials = (raisonSociale, nom, prenom) => {
    if (raisonSociale && raisonSociale.trim()) {
      const parts = raisonSociale.trim().split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }
      return raisonSociale.slice(0, 2).toUpperCase();
    }
    const n = nom ? nom[0] : '';
    const p = prenom ? prenom[0] : '';
    return (p + n).toUpperCase() || 'CL';
  };

  const adminName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() : 'Nadia El Mansouri';
  const adminInitials = user ? `${(user.prenom || 'N')[0]}${(user.nom || 'E')[0]}`.toUpperCase() : 'NE';

  return (
    <div className="clients-page-container">
      {/* ── Topbar (No sidebar) ────────────────────────────────── */}
      <Navbar currentTitle="Clients" user={user} onLogout={onLogout} />

      {/* ── Main Content ──────────────────────────────────────── */}
      <main className="clients-main">
        {/* Page Header */}
        <div className="clients-header-section">
          <div className="clients-header-titles">
            <h1>Clients</h1>
            <p>
              {isManager
                ? 'Clients rattachés uniquement aux projets qui vous sont assignés.'
                : 'Gérez les organisations clientes et leurs accès.'}
            </p>
          </div>

          {!isManager && (
            <button className="btn-primary-add" onClick={handleOpenCreate}>
              <Icon name="plus" size={16} />
              <span>Ajouter un client</span>
            </button>
          )}
        </div>

        {/* Toolbar: Search, Filters, Export */}
        <div className="clients-toolbar">
          <div className="clients-filter-search">
            <span className="search-icon"><Icon name="search" size={16} /></span>
            <input
              type="text"
              placeholder="Rechercher..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="clear-search" onClick={() => setSearchQuery('')} aria-label="Effacer recherche">
                <Icon name="close" size={14} />
              </button>
            )}
          </div>

          <div className="clients-toolbar-actions">
            {/* Filter Status Button */}
            <div style={{ position: 'relative' }}>
              <button
                className="btn-secondary-action"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
              >
                <Icon name="filter" size={15} />
                <span>
                  {statusFilter === 'ALL' && 'Filtres'}
                  {statusFilter === 'ACTIVE' && 'Filtre : Actifs'}
                  {statusFilter === 'INACTIVE' && 'Filtre : Inactifs'}
                </span>
              </button>
              {showFilterMenu && (
                <div className="dropdown-menu" style={{ minWidth: '160px' }}>
                  <button
                    className="dropdown-item"
                    onClick={() => { setStatusFilter('ALL'); setShowFilterMenu(false); }}
                  >
                    Tous les statuts
                  </button>
                  <button
                    className="dropdown-item"
                    onClick={() => { setStatusFilter('ACTIVE'); setShowFilterMenu(false); }}
                  >
                    Actifs uniquement
                  </button>
                  <button
                    className="dropdown-item"
                    onClick={() => { setStatusFilter('INACTIVE'); setShowFilterMenu(false); }}
                  >
                    Désactivés uniquement
                  </button>
                </div>
              )}
            </div>

            {/* Export Button */}
            <button className="btn-secondary-action" onClick={handleExportCSV}>
              <Icon name="download" size={15} />
              <span>Exporter</span>
            </button>
          </div>
        </div>

        {/* ── Table Card ───────────────────────────────────────── */}
        <div className="clients-card">
          {loading ? (
            <div className="empty-table-state">
              <p>Chargement des clients en cours...</p>
            </div>
          ) : error ? (
            <div className="empty-table-state">
              <h3 style={{ color: '#dc2626' }}>Erreur de chargement</h3>
              <p>{error}</p>
              <button className="btn-secondary-action" onClick={fetchClients}>
                Réessayer
              </button>
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="empty-table-state">
              <Icon name="users" size={36} />
              <h3>Aucun client trouvé</h3>
              <p>
                {searchQuery || statusFilter !== 'ALL'
                  ? 'Aucun résultat ne correspond à vos filtres de recherche.'
                  : "Vous n'avez pas encore enregistré de client."}
              </p>
              {!searchQuery && statusFilter === 'ALL' && !isManager && (
                <button
                  className="projects-btn-new"
                  style={{ margin: '16px auto 0' }}
                  onClick={handleOpenCreate}
                >
                  <Icon name="plus" size={15} />
                  <span>Ajouter votre premier client</span>
                </button>
              )}
            </div>
          ) : (
            <table className="clients-table">
              <thead>
                <tr>
                  <th>Organisation / Utilisateur</th>
                  <th>Contact / Spécialité</th>
                  <th>Portefeuille</th>
                  <th>Statut</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((client) => {
                  const clientCode = `CLI-${String(client.id).padStart(3, '0')}`;
                  const initials = getInitials(client.raisonSociale, client.nom, client.prenom);
                  const isMenuOpen = activeMenuId === client.id;

                  return (
                    <tr key={client.id}>
                      {/* Organisation & Code */}
                      <td>
                        <div className="org-user-cell">
                          <div className="org-avatar">{initials}</div>
                          <div className="org-details">
                            <span className="org-name">{client.raisonSociale}</span>
                            <span className="org-code">
                              {clientCode} • {client.prenom} {client.nom}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Contact / Spécialité */}
                      <td>
                        <div className="contact-cell">
                          <span className="contact-email">{client.email}</span>
                          {client.telephone && (
                            <span className="contact-phone">{client.telephone}</span>
                          )}
                        </div>
                      </td>

                      {/* Portefeuille */}
                      <td>
                        <div className="portfolio-cell">
                          <button
                            type="button"
                            className="assoc-projects-badge-btn"
                            onClick={() => setModalProjets(client)}
                            title="Voir les projets associés"
                          >
                            <Icon name="folder" size={13} />
                            <span>{`${client.nbProjets ?? (client.projets || []).length} projet${(client.nbProjets ?? (client.projets || []).length) > 1 ? 's' : ''}`}</span>
                          </button>
                        </div>
                      </td>

                      {/* Statut Pill */}
                      <td>
                        <span className={`status-pill ${client.actif ? 'actif' : client.statut === 'Invité' ? 'invitation' : 'desactive'}`}>
                          <span className="dot" />
                          <span>{client.statut || (client.actif ? 'Actif' : 'Désactivé')}</span>
                        </span>
                      </td>

                      {/* Menu Actions (•••) */}
                      <td className="actions-cell">
                        {!isManager ? (
                          <button
                            className="btn-dots-menu"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(isMenuOpen ? null : client.id);
                            }}
                            aria-label="Actions"
                          >
                            •••
                          </button>
                        ) : null}

                        {isMenuOpen && (
                          <div className="dropdown-menu" ref={menuRef}>
                            <button
                              className="dropdown-item"
                              onClick={() => handleOpenEdit(client)}
                            >
                              <Icon name="settings" size={14} />
                              <span>Modifier</span>
                            </button>
                            <button
                              className="dropdown-item"
                              onClick={() => handleToggleStatus(client)}
                            >
                              <Icon name="workflow" size={14} />
                              <span>{client.actif ? 'Désactiver le compte' : 'Activer le compte'}</span>
                            </button>
                            <button
                              className="dropdown-item"
                              onClick={() => handleResetPassword(client)}
                            >
                              <Icon name="lock" size={14} />
                              <span>{client.statut === 'Invité' ? 'Renvoyer l’invitation' : 'Réinitialiser mot de passe'}</span>
                            </button>
                            {client.statut === 'Invité' && <button className="dropdown-item" onClick={async () => { await api.delete(`/clients/${client.id}/invitation`); fetchClients(); }}><Icon name="close" size={14} /><span>Annuler l’invitation</span></button>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {!loading && filteredClients.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={Math.ceil(filteredClients.length / pageSize)}
              onPageChange={setCurrentPage}
              totalItems={filteredClients.length}
              pageSize={pageSize}
              label="clients"
            />
          )}
        </div>
      </main>

      {/* ── Modal Projets Associés ── */}
      {modalProjets && (
        <ProjetsAssociesModal
          isOpen={Boolean(modalProjets)}
          onClose={() => setModalProjets(null)}
          entityName={modalProjets.raisonSociale || `${modalProjets.prenom} ${modalProjets.nom}`}
          entityType="client"
          projets={modalProjets.projets || []}
        />
      )}

      {/* ── Modal Add / Edit Client (Screenshot 2 Faithful Recreation) ─ */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-header-titles">
                <div className="modal-eyebrow">
                  {editingClient ? 'MODIFIER ÉLÉMENT' : 'NOUVEL ÉLÉMENT'}
                </div>
                <h2>Client</h2>
              </div>
              <button className="modal-close-btn" onClick={handleCloseModal} aria-label="Fermer">
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm}>
              <div className="modal-body">
                {formError && (
                  <div className="modal-error-banner">
                    {formError}
                  </div>
                )}

                {/* Raison Sociale */}
                <div className="form-group">
                  <label>
                    Intitulé / Organisation <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Nom du client / Raison sociale"
                    value={formData.raisonSociale}
                    onChange={(e) => setFormData({ ...formData, raisonSociale: e.target.value })}
                    required
                  />
                </div>

                {/* Prénom & Nom */}
                <div className="form-row">
                  <div className="form-group">
                    <label>
                      Prénom du contact <span className="required">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Karim"
                      value={formData.prenom}
                      onChange={(e) => setFormData({ ...formData, prenom: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>
                      Nom du contact <span className="required">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Benani"
                      value={formData.nom}
                      onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
                      required
                    />
                  </div>
                </div>

                {/* Email */}
                <div className="form-group">
                  <label>
                    Email professionnel <span className="required">*</span>
                  </label>
                  <input
                    type="email"
                    placeholder="Ex: karim.benani@techsolutions.ma"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>

                {/* Téléphone */}
                <div className="form-group">
                  <label>Numéro de téléphone</label>
                  <input
                    type="tel"
                    placeholder="Ex: +212 6 12 34 56 78"
                    value={formData.telephone}
                    onChange={(e) => setFormData({ ...formData, telephone: e.target.value })}
                  />
                </div>

                {!editingClient && <p className="form-help">Un email d’invitation permettra au client de définir son mot de passe.</p>}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-modal-cancel"
                  onClick={handleCloseModal}
                  disabled={submitting}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="btn-modal-submit"
                  disabled={submitting}
                >
                  {submitting
                    ? 'En cours...'
                    : editingClient
                    ? 'Enregistrer'
                    : 'Créer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
