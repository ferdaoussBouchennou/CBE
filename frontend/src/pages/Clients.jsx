import Navbar from '../components/Navbar';
// src/pages/Clients.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../api/axios';
import Icon from '../components/Icon';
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

  // Modal Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [formData, setFormData] = useState({
    raisonSociale: '',
    nom: '',
    prenom: '',
    email: '',
    telephone: '',
    motDePasse: '',
    projetId: ''
  });
  const [projects, setProjects] = useState([]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal Temp Password Display
  const [tempPasswordModal, setTempPasswordModal] = useState({
    isOpen: false,
    clientName: '',
    tempPassword: ''
  });
  const [copied, setCopied] = useState(false);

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
    api.get('/projects')
      .then((res) => setProjects(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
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
      telephone: '',
      motDePasse: '',
      projetId: ''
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
      telephone: client.telephone || '',
      motDePasse: '',
      projetId: ''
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
          telephone: formData.telephone.trim(),
          motDePasse: formData.motDePasse.trim() || undefined,
          projetId: formData.projetId ? Number(formData.projetId) : null
        };
        const res = await api.post('/clients', payload);
        handleCloseModal();
        fetchClients();
        showToast(`Client "${res.data.raisonSociale}" créé avec succès.`);

        // Si mot de passe temporaire généré, afficher modal dédiée
        if (res.data.tempPassword) {
          setTempPasswordModal({
            isOpen: true,
            clientName: `${res.data.prenom} ${res.data.nom} (${res.data.raisonSociale})`,
            tempPassword: res.data.tempPassword
          });
          setCopied(false);
        }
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
      showToast(`Mot de passe réinitialisé pour "${client.raisonSociale}".`);
      if (res.data.tempPassword) {
        setTempPasswordModal({
          isOpen: true,
          clientName: `${client.prenom} ${client.nom} (${client.raisonSociale})`,
          tempPassword: res.data.tempPassword
        });
        setCopied(false);
      }
    } catch (err) {
      console.error('Erreur réinitialisation mot de passe:', err);
      const msg = err.response?.data?.error || 'Erreur lors de la réinitialisation.';
      showToast(msg);
    }
  };

  // ── Copy Temp Password to Clipboard ─────────────────────────
  const handleCopyPassword = () => {
    if (tempPasswordModal.tempPassword) {
      navigator.clipboard.writeText(tempPasswordModal.tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      showToast('Mot de passe copié dans le presse-papier !');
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
                {filteredClients.map((client) => {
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
                        <span className="portfolio-cell">
                          {`${client.nbProjets ?? 0} projet${(client.nbProjets ?? 0) > 1 ? 's' : ''}`}
                        </span>
                      </td>

                      {/* Statut Pill */}
                      <td>
                        <span className={`status-pill ${client.actif ? 'actif' : 'desactive'}`}>
                          <span className="dot" />
                          <span>{client.actif ? 'Actif' : 'Désactivé'}</span>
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
                              <span>Réinitialiser mot de passe</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>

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

                <div className="form-group">
                  <label>Projet à assigner</label>
                  <select
                    value={formData.projetId}
                    onChange={(e) => setFormData({ ...formData, projetId: e.target.value })}
                  >
                    <option value="">Sélectionner un projet</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code ? `[${p.code}] ` : ''}{p.nom}
                      </option>
                    ))}
                  </select>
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

                {/* Mot de passe (création seulement) */}
                {!editingClient && (
                  <div className="form-group">
                    <label>Mot de passe temporaire (optionnel)</label>
                    <input
                      type="text"
                      placeholder="Laisser vide pour générer automatiquement"
                      value={formData.motDePasse}
                      onChange={(e) => setFormData({ ...formData, motDePasse: e.target.value })}
                    />
                    <span className="form-help">
                      S’il est vide, un mot de passe est généré et envoyé par e-mail avec les identifiants.
                    </span>
                  </div>
                )}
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

      {/* ── Modal Affichage Mot de Passe Temporaire ───────────── */}
      {tempPasswordModal.isOpen && (
        <div className="modal-overlay" onClick={() => setTempPasswordModal({ isOpen: false, clientName: '', tempPassword: '' })}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <div className="modal-header-titles">
                <div className="modal-eyebrow">ACCÈS CLIENT GÉNÉRÉ</div>
                <h2>Mot de passe temporaire</h2>
              </div>
              <button
                className="modal-close-btn"
                onClick={() => setTempPasswordModal({ isOpen: false, clientName: '', tempPassword: '' })}
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ gap: '16px' }}>
              <p style={{ margin: 0, fontSize: '14px', color: '#334155' }}>
                Un compte client a été configuré pour <strong>{tempPasswordModal.clientName}</strong>.
                Un e-mail contenant ces identifiants a été envoyé.
              </p>

              <div className="temp-pwd-box">
                <span className="temp-pwd-value">{tempPasswordModal.tempPassword}</span>
                <button className="btn-copy-pwd" onClick={handleCopyPassword}>
                  <Icon name={copied ? 'check' : 'file'} size={14} />
                  <span>{copied ? 'Copié !' : 'Copier'}</span>
                </button>
              </div>

              <div className="temp-pwd-notice">
                ⚠️ <strong>Important (RG-07 &amp; RG-09) :</strong> Transmettez ce mot de passe temporaire au client. Il expirera dans 7 jours et le client devra obligatoirement le changer lors de sa première connexion.
              </div>
            </div>

            <div className="modal-footer">
              <button
                className="btn-modal-submit"
                onClick={() => setTempPasswordModal({ isOpen: false, clientName: '', tempPassword: '' })}
              >
                J'ai noté le mot de passe
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
