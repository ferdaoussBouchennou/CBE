import Navbar from '../../components/Navbar';
// src/pages/managers/ManagersPage.jsx
// Page de gestion des managers fidèle à la maquette Espace Entreprise CBE
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { fetchManagers, toggleManagerStatus, deleteManager, cancelManagerInvitation } from '../../api/managers';
import ManagerModal from './ManagerModal';
import ResetPasswordModal from './ResetPasswordModal';
import ProjetsAssociesModal from '../../components/ProjetsAssociesModal';
import { Pagination } from '../../components/ui';
import Icon from '../../components/Icon';
import './managers.css';

/* ─── Initials Generator ─── */
function getManagerInitials(m) {
  const pre = m.prenom?.[0] || '';
  const nom = m.nom?.[0] || '';
  return (pre + nom).toUpperCase() || 'MG';
}

/* ─── Confirm toggle status modal ─── */
function ConfirmToggleModal({ manager, onClose, onConfirm, loading }) {
  const deactivate = manager.actif;
  return (
    <div className="mgr-modal-overlay" onClick={onClose}>
      <div className="mgr-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
        <div style={{ padding: '24px 28px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              background: deactivate ? '#fee2e2' : '#d1fae5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            {deactivate ? (
              <svg width="20" height="20" fill="none" viewBox="0 0 24 24">
                <path stroke="#dc2626" strokeWidth="2" strokeLinecap="round" d="M18 6L6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg width="20" height="20" fill="none" viewBox="0 0 24 24">
                <path stroke="#16a34a" strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7" />
              </svg>
            )}
          </div>
          <h3 style={{ margin: 0, fontSize: 17, color: '#0f172a' }}>
            {deactivate ? 'Désactiver le manager' : 'Activer le manager'}
          </h3>
        </div>
        <div style={{ padding: '0 28px 20px', fontSize: 14, color: '#475569', lineHeight: 1.5 }}>
          {deactivate ? (
            <>
              Voulez-vous désactiver le compte manager de{' '}
              <strong>{manager.prenom} {manager.nom}</strong> ?
              Il ne pourra plus se connecter à la plateforme.
            </>
          ) : (
            <>
              Voulez-vous réactiver le compte de{' '}
              <strong>{manager.prenom} {manager.nom}</strong> ?
            </>
          )}
        </div>
        <div className="mgr-modal-footer">
          <button className="mgr-btn-cancel" onClick={onClose} disabled={loading}>
            Annuler
          </button>
          <button
            className="mgr-btn-submit"
            style={{ background: deactivate ? '#dc2626' : '#16a34a' }}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading && <span className="mgr-spinner-ring" style={{ width: 14, height: 14, borderWidth: 2 }} />}
            {deactivate ? 'Désactiver' : 'Activer'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Confirm Delete Modal ─── */
function ConfirmDeleteModal({ manager, onClose, onConfirm, loading }) {
  return (
    <div className="mgr-modal-overlay" onClick={onClose}>
      <div className="mgr-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
        <div style={{ padding: '24px 28px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              background: '#fee2e2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <svg width="20" height="20" fill="none" viewBox="0 0 24 24">
              <path stroke="#dc2626" strokeWidth="2" strokeLinecap="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <h3 style={{ margin: 0, fontSize: 17, color: '#0f172a' }}>
            Supprimer le manager
          </h3>
        </div>
        <div style={{ padding: '0 28px 20px', fontSize: 14, color: '#475569', lineHeight: 1.5 }}>
          Êtes-vous sûr de vouloir supprimer le compte de{' '}
          <strong>{manager.prenom} {manager.nom}</strong> ?
          {manager.nbProjets > 0 && (
            <div style={{ marginTop: 8, padding: 8, background: '#fef3c7', borderRadius: 6, color: '#92400e', fontSize: 13 }}>
              Ce manager gère actuellement {manager.nbProjets} projet(s). Le compte sera archivé et désactivé afin de préserver l'historique des projets.
            </div>
          )}
        </div>
        <div className="mgr-modal-footer">
          <button className="mgr-btn-cancel" onClick={onClose} disabled={loading}>
            Annuler
          </button>
          <button
            className="mgr-btn-submit"
            style={{ background: '#dc2626' }}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading && <span className="mgr-spinner-ring" style={{ width: 14, height: 14, borderWidth: 2 }} />}
            Supprimer
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Component ─── */
export default function ManagersPage({ user, onLogout }) {
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterActif, setFilterActif] = useState(null); // null = Tous, true, false
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Modals
  const [modalCreate, setModalCreate] = useState(false);
  const [modalEdit, setModalEdit] = useState(null);
  const [modalToggle, setModalToggle] = useState(null);
  const [modalDelete, setModalDelete] = useState(null);
  const [modalReset, setModalReset] = useState(null);
  const [modalProjets, setModalProjets] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const menuRef = useRef(null);
  const filterRef = useRef(null);
  const userMenuRef = useRef(null);

  /* ─── Data Fetching ─── */
  const loadManagers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchManagers(search, filterActif);
      setManagers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement managers:', err);
    } finally {
      setLoading(false);
    }
  }, [search, filterActif]);

  useEffect(() => {
    loadManagers();
  }, [loadManagers]);

  // Click outside to close menus
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveMenuId(null);
      }
      if (filterRef.current && !filterRef.current.contains(e.target)) {
        setShowFilterMenu(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  /* ─── Handlers ─── */
  const handleToggleStatusConfirm = async () => {
    if (!modalToggle) return;
    setActionLoading(true);
    try {
      const newActif = !modalToggle.actif;
      await toggleManagerStatus(modalToggle.id, newActif);
      setManagers(prev =>
        prev.map(m => (m.id === modalToggle.id ? { ...m, actif: newActif } : m))
      );
      setModalToggle(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors du changement de statut');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!modalDelete) return;
    setActionLoading(true);
    try {
      await deleteManager(modalDelete.id);
      loadManagers();
      setModalDelete(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la suppression');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaved = () => {
    loadManagers();
  };

  /* ─── Export CSV ─── */
  const handleExportCSV = () => {
    if (managers.length === 0) return;
    const headers = ['ID', 'Nom', 'Prénom', 'Email', 'Téléphone', 'Portefeuille', 'Statut'];
    const rows = managers.map(m => [
      m.id,
      `"${m.nom || ''}"`,
      `"${m.prenom || ''}"`,
      `"${m.email || ''}"`,
      `"${m.telephone || ''}"`,
      `"${m.nbProjets || 0} projet(s)"`,
      `"${m.statut || (m.actif ? 'Actif' : 'Inactif')}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `cbe_managers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const displayedManagers = useMemo(() => {
    return managers;
  }, [managers]);

  const userInitials = useMemo(() => {
    if (!user) return 'NE';
    const p = user.prenom?.[0] || '';
    const n = user.nom?.[0] || '';
    return (p + n).toUpperCase() || 'NE';
  }, [user]);

  const userName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() : 'Nadia El Mansouri';

  return (
    <div className="mgr-page-container">
      {/* ── Top Header Bar ── */}
      <Navbar currentTitle="Managers" user={user} onLogout={onLogout} />

      {/* ── Main Content Body ── */}
      <main className="mgr-main-content">
        {/* Title and Add Button Section */}
        <div className="mgr-header-section">
          <div className="mgr-header-titles">
            <h1>Managers</h1>
            <p>Administrez les collaborateurs et leurs accès à la plateforme.</p>
          </div>

          <button
            type="button"
            className="mgr-btn-primary-add"
            onClick={() => setModalCreate(true)}
          >
            <Icon name="plus" size={16} />
            <span>Ajouter un manager</span>
          </button>
        </div>

        {/* Toolbar: Search input + Filters + Exporter */}
        <div className="mgr-toolbar-row">
          <div className="mgr-filter-search">
            <span className="search-icon">
              <Icon name="search" size={16} />
            </span>
            <input
              type="text"
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                className="mgr-clear-search"
                onClick={() => setSearch('')}
                aria-label="Effacer"
              >
                ×
              </button>
            )}
          </div>

          <div className="mgr-toolbar-actions">
            {/* Filtres dropdown */}
            <div style={{ position: 'relative' }} ref={filterRef}>
              <button
                type="button"
                className="mgr-btn-secondary-action"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
              >
                <Icon name="filter" size={16} />
                <span>Filtres</span>
              </button>

              {showFilterMenu && (
                <div className="mgr-filter-dropdown-menu">
                  <button
                    type="button"
                    className={`mgr-filter-dropdown-item ${filterActif === null ? 'active' : ''}`}
                    onClick={() => { setFilterActif(null); setShowFilterMenu(false); }}
                  >
                    Tous les statuts
                  </button>
                  <button
                    type="button"
                    className={`mgr-filter-dropdown-item ${filterActif === true ? 'active' : ''}`}
                    onClick={() => { setFilterActif(true); setShowFilterMenu(false); }}
                  >
                    Actifs uniquement
                  </button>
                  <button
                    type="button"
                    className={`mgr-filter-dropdown-item ${filterActif === false ? 'active' : ''}`}
                    onClick={() => { setFilterActif(false); setShowFilterMenu(false); }}
                  >
                    Inactifs uniquement
                  </button>
                </div>
              )}
            </div>

            {/* Exporter button */}
            <button
              type="button"
              className="mgr-btn-secondary-action"
              onClick={handleExportCSV}
              disabled={managers.length === 0}
            >
              <Icon name="download" size={16} />
              <span>Exporter</span>
            </button>
          </div>
        </div>

        {/* Table Card */}
        <div className="mgr-table-card">
          {loading ? (
            <div className="mgr-spinner">
              <div className="mgr-spinner-ring" />
            </div>
          ) : displayedManagers.length === 0 ? (
            <div className="mgr-empty-state">
              <Icon name="users" size={42} />
              <h3>Aucun manager trouvé</h3>
              <p>Commencez par ajouter votre premier manager ou modifiez vos critères de recherche.</p>
              <button
                type="button"
                className="projects-btn-new"
                style={{ marginTop: 16, margin: '16px auto 0' }}
                onClick={() => setModalCreate(true)}
              >
                <Icon name="plus" size={16} />
                <span>Ajouter un manager</span>
              </button>
            </div>
          ) : (
            <table className="mgr-data-table">
              <thead>
                <tr>
                  <th style={{ width: '45%' }}>ORGANISATION / UTILISATEUR</th>
                  <th style={{ width: '25%' }}>PORTEFEUILLE</th>
                  <th style={{ width: '20%' }}>STATUT</th>
                  <th style={{ width: '10%', textAlign: 'right' }}></th>
                </tr>
              </thead>
              <tbody>
                {displayedManagers.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((m) => {
                  const isMenuOpen = activeMenuId === m.id;
                  const initials = getManagerInitials(m);
                  const fullName = `${m.prenom || ''} ${m.nom || ''}`.trim() || 'Manager';
                  const nbP = m.nbProjets ?? 0;
                  const portefeuilleText = `${nbP} projet${nbP > 1 ? 's' : ''}`;

                  let statusClass = 'actif';
                  let statusLabel = 'Actif';
                  if (!m.actif && m.mustChangePassword) {
                    statusClass = 'invitation';
                    statusLabel = 'Invité';
                  } else if (!m.actif) {
                    statusClass = 'inactif';
                    statusLabel = 'Désactivé';
                  }

                  return (
                    <tr key={m.id}>
                      {/* ORGANISATION / UTILISATEUR */}
                      <td>
                        <div className="mgr-user-cell">
                          <div className="mgr-user-avatar">{initials}</div>
                          <div className="mgr-user-details">
                            <span className="mgr-user-name">{fullName}</span>
                            <span className="mgr-user-sub">Manager</span>
                          </div>
                        </div>
                      </td>

                      {/* PORTEFEUILLE */}
                      <td>
                        <div className="mgr-portefeuille-cell">
                          <button
                            type="button"
                            className="assoc-projects-badge-btn"
                            onClick={() => setModalProjets(m)}
                            title="Voir les projets associés"
                          >
                            <Icon name="folder" size={13} />
                            <span>{`${m.nbProjets ?? (m.projetsAssocies || []).length} projet${(m.nbProjets ?? (m.projetsAssocies || []).length) > 1 ? 's' : ''}`}</span>
                          </button>
                        </div>
                      </td>

                      {/* STATUT */}
                      <td>
                        <span className={`mgr-status-pill ${statusClass}`}>
                          <span className="status-dot" />
                          <span>{statusLabel}</span>
                        </span>
                      </td>

                      {/* ACTIONS */}
                      <td>
                        <div className="mgr-row-actions-wrap" ref={isMenuOpen ? menuRef : null}>
                          <button
                            type="button"
                            className="mgr-action-dots-btn"
                            onClick={() => setActiveMenuId(isMenuOpen ? null : m.id)}
                            aria-label="Actions"
                          >
                            <Icon name="more" size={18} />
                          </button>

                          {isMenuOpen && (
                            <div className="mgr-actions-dropdown">
                              <button
                                type="button"
                                className="mgr-actions-dropdown-item"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setModalEdit(m);
                                }}
                              >
                                <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                </svg>
                                <span>Modifier</span>
                              </button>

                              <button
                                type="button"
                                className="mgr-actions-dropdown-item"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  if (m.statut === 'Invité') cancelManagerInvitation(m.id).then(loadManagers).catch((err) => alert(err.response?.data?.error || 'Impossible d’annuler l’invitation.'));
                                  else setModalToggle(m);
                                }}
                              >
                                {m.actif ? (
                                  <>
                                    <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="#d97706">
                                      <path strokeWidth="2" strokeLinecap="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                                    </svg>
                                    <span>Désactiver</span>
                                  </>
                                ) : (
                                  <>
                                    <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="#16a34a">
                                      <path strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7" />
                                    </svg>
                                    <span>{m.statut === 'Invité' ? 'Annuler l’invitation' : 'Activer'}</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                className="mgr-actions-dropdown-item"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setModalReset(m);
                                }}
                              >
                                <Icon name="lock" size={15} />
                                <span>{m.statut === 'Invité' ? 'Renvoyer l’invitation' : 'Réinitialiser mot de passe'}</span>
                              </button>

                              <button
                                type="button"
                                className="mgr-actions-dropdown-item danger"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setModalDelete(m);
                                }}
                              >
                                <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                <span>Supprimer</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {!loading && displayedManagers.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={Math.ceil(displayedManagers.length / pageSize)}
              onPageChange={setCurrentPage}
              totalItems={displayedManagers.length}
              pageSize={pageSize}
              label="managers"
            />
          )}
        </div>
      </main>

      {/* ── Modal Projets Associés ── */}
      {modalProjets && (
        <ProjetsAssociesModal
          isOpen={Boolean(modalProjets)}
          onClose={() => setModalProjets(null)}
          entityName={`${modalProjets.prenom} ${modalProjets.nom}`}
          entityType="manager"
          projets={modalProjets.projetsAssocies || []}
        />
      )}

      {/* ── Modals ── */}
      {modalCreate && (
        <ManagerModal
          currentUser={user}
          onClose={() => setModalCreate(false)}
          onSaved={handleSaved}
        />
      )}

      {modalEdit && (
        <ManagerModal
          manager={modalEdit}
          currentUser={user}
          onClose={() => setModalEdit(null)}
          onSaved={handleSaved}
        />
      )}

      {modalToggle && (
        <ConfirmToggleModal
          manager={modalToggle}
          onClose={() => setModalToggle(null)}
          onConfirm={handleToggleStatusConfirm}
          loading={actionLoading}
        />
      )}

      {modalDelete && (
        <ConfirmDeleteModal
          manager={modalDelete}
          onClose={() => setModalDelete(null)}
          onConfirm={handleDeleteConfirm}
          loading={actionLoading}
        />
      )}

      {modalReset && (
        <ResetPasswordModal
          manager={modalReset}
          onClose={() => setModalReset(null)}
          onResetSuccess={handleSaved}
        />
      )}
    </div>
  );
}
