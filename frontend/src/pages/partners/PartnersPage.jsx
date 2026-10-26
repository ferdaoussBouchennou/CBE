// src/pages/partners/PartnersPage.jsx
// Page de gestion des partenaires fidèle à la maquette Espace Entreprise CBE
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { fetchPartners, togglePartnerStatus } from '../../api/partners';
import PartnerModal from './PartnerModal';
import ResetPasswordModal from './ResetPasswordModal';
import Icon from '../../components/Icon';
import './partners.css';

/* ─── Initials Generator ─── */
function getPartnerInitials(p) {
  if (p.raisonSociale && p.raisonSociale.trim().length > 0) {
    const parts = p.raisonSociale.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return p.raisonSociale.slice(0, 2).toUpperCase();
  }
  const pre = p.prenom?.[0] || '';
  const nom = p.nom?.[0] || '';
  return (pre + nom).toUpperCase() || 'PA';
}

/* ─── Confirm toggle status modal ─── */
function ConfirmToggleModal({ partner, onClose, onConfirm, loading }) {
  const deactivate = partner.actif;
  return (
    <div className="part-modal-overlay" onClick={onClose}>
      <div className="part-confirm-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              background: deactivate ? '#fee2e2' : '#d1fae5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {deactivate ? (
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24">
                <path
                  stroke="#991b1b"
                  strokeWidth="2"
                  strokeLinecap="round"
                  d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636"
                />
              </svg>
            ) : (
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24">
                <path stroke="#065f46" strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7" />
              </svg>
            )}
          </div>
          <h3 style={{ margin: 0, fontSize: 17, color: '#0f172a' }}>
            {deactivate ? 'Désactiver le compte' : 'Activer le compte'}
          </h3>
        </div>
        <p style={{ margin: '0 0 20px', fontSize: 14, color: '#475569', lineHeight: 1.5 }}>
          {deactivate ? (
            <>
              Voulez-vous désactiver le compte partenaire de{' '}
              <strong>{partner.prenom} {partner.nom}</strong> ({partner.raisonSociale}) ?
              Il ne pourra plus accéder à son espace.
            </>
          ) : (
            <>
              Voulez-vous réactiver le compte partenaire de{' '}
              <strong>{partner.prenom} {partner.nom}</strong> ({partner.raisonSociale}) ?
            </>
          )}
        </p>
        <div className="part-confirm-btns">
          <button className="part-btn-cancel" onClick={onClose} disabled={loading}>
            Annuler
          </button>
          <button
            className="part-btn-submit"
            style={{ background: deactivate ? '#dc2626' : '#16a34a' }}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading && <span className="part-spinner-ring" style={{ width: 14, height: 14 }} />}
            {deactivate ? 'Désactiver' : 'Activer'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Component ─── */
export default function PartnersPage({ user, onLogout }) {
  const [partners, setPartners] = useState([]);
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
  const [modalReset, setModalReset] = useState(null);
  const [toggleLoading, setToggleLoading] = useState(false);

  const menuRef = useRef(null);
  const filterRef = useRef(null);
  const userMenuRef = useRef(null);

  /* ─── Data Fetching ─── */
  const loadPartners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPartners(search, filterActif);
      setPartners(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement partenaires:', err);
    } finally {
      setLoading(false);
    }
  }, [search, filterActif]);

  useEffect(() => {
    const delay = setTimeout(loadPartners, 300);
    return () => clearTimeout(delay);
  }, [loadPartners]);

  // Click outside listener for all dropdowns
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

  /* ─── Toggle Partner Status ─── */
  const handleConfirmToggle = async () => {
    if (!modalToggle) return;
    setToggleLoading(true);
    try {
      await togglePartnerStatus(modalToggle.id, !modalToggle.actif);
      setModalToggle(null);
      loadPartners();
    } catch (err) {
      console.error('Erreur changement statut:', err);
    } finally {
      setToggleLoading(false);
    }
  };

  /* ─── After Modal Save ─── */
  const handleSaved = () => {
    loadPartners();
  };

  /* ─── Export CSV ─── */
  const handleExportCSV = () => {
    if (partners.length === 0) return;
    const headers = ['ID', 'Référence', 'Organisation', 'Nom Contact', 'Prénom Contact', 'Email', 'Téléphone', 'Statut'];
    const rows = partners.map((p) => [
      p.id,
      `PAR-${String(p.id).padStart(3, '0')}`,
      `"${p.raisonSociale || ''}"`,
      `"${p.nom || ''}"`,
      `"${p.prenom || ''}"`,
      p.email,
      p.telephone || '',
      p.actif ? 'Actif' : 'Inactif'
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `CBE_Partenaires_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Profile data
  const adminName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() : 'Nadia El Mansouri';
  const adminInitials = user ? `${(user.prenom || 'N')[0]}${(user.nom || 'E')[0]}`.toUpperCase() : 'NE';

  // Filter label
  const filterLabel = useMemo(() => {
    if (filterActif === true) return 'Filtre : Actifs';
    if (filterActif === false) return 'Filtre : Inactifs';
    return 'Filtres';
  }, [filterActif]);

  return (
    <div className="part-page-container">
      {/* ── Top Header Bar (Faithful to Mockup) ────────────────── */}
      <header className="part-topbar">
        {/* Breadcrumb */}
        <div className="part-breadcrumb">
          <span className="crumb-root">Entreprise</span>
          <span className="crumb-separator">&gt;</span>
          <span className="crumb-current">Partenaires</span>
        </div>

        {/* Right side actions */}
        <div className="part-topbar-actions">
          {/* Global Search Bar with ⌘ K */}
          <div className="part-global-search">
            <span className="search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              placeholder="Rechercher dans CBE..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="shortcut-badge">⌘ K</span>
          </div>

          {/* Notifications button */}
          <button className="part-icon-btn-header" title="Notifications" aria-label="Notifications">
            <Icon name="bell" size={17} />
            <span className="part-notification-dot" />
          </button>

          {/* User Profile dropdown */}
          <div
            ref={userMenuRef}
            className="part-user-profile"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            title="Profil administrateur"
          >
            <div className="part-profile-avatar">{adminInitials}</div>
            <div className="part-profile-info">
              <span className="part-profile-name">{adminName}</span>
              <span className="part-profile-role">Admin</span>
            </div>
            <Icon name="chevron" size={14} />

            {userMenuOpen && (
              <div className="part-user-dropdown" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="part-dropdown-logout-item"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onLogout();
                  }}
                >
                  <Icon name="logout" size={15} />
                  <span>Se déconnecter</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Main Content Area ─────────────────────────────────── */}
      <main className="part-main-content">
        {/* Page Title & Add Button Section */}
        <div className="part-header-section">
          <div className="part-header-titles">
            <div className="eyebrow-tag">RÉPERTOIRE</div>
            <h1>Partenaires</h1>
            <p>Gérez vos prestataires et leurs volets de collaboration.</p>
          </div>

          <button
            type="button"
            className="part-btn-primary-add"
            onClick={() => setModalCreate(true)}
          >
            <Icon name="plus" size={16} />
            <span>Ajouter un partenaire</span>
          </button>
        </div>

        {/* Toolbar: Search, Filters, Export */}
        <div className="part-toolbar-row">
          <div className="part-filter-search">
            <span className="search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="part-clear-search"
                onClick={() => setSearch('')}
                aria-label="Effacer recherche"
              >
                ×
              </button>
            )}
          </div>

          <div className="part-toolbar-actions">
            {/* Filter Dropdown */}
            <div ref={filterRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="part-btn-secondary-action"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
              >
                <Icon name="filter" size={15} />
                <span>{filterLabel}</span>
              </button>

              {showFilterMenu && (
                <div className="part-filter-dropdown-menu">
                  <button
                    type="button"
                    className={`part-filter-dropdown-item ${filterActif === null ? 'active' : ''}`}
                    onClick={() => {
                      setFilterActif(null);
                      setShowFilterMenu(false);
                    }}
                  >
                    Tous les statuts
                  </button>
                  <button
                    type="button"
                    className={`part-filter-dropdown-item ${filterActif === true ? 'active' : ''}`}
                    onClick={() => {
                      setFilterActif(true);
                      setShowFilterMenu(false);
                    }}
                  >
                    Actifs uniquement
                  </button>
                  <button
                    type="button"
                    className={`part-filter-dropdown-item ${filterActif === false ? 'active' : ''}`}
                    onClick={() => {
                      setFilterActif(false);
                      setShowFilterMenu(false);
                    }}
                  >
                    Inactifs uniquement
                  </button>
                </div>
              )}
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              className="part-btn-secondary-action"
              onClick={handleExportCSV}
            >
              <Icon name="download" size={15} />
              <span>Exporter</span>
            </button>
          </div>
        </div>

        {/* Partners Table Card */}
        <div className="part-table-card">
          {loading ? (
            <div className="part-loading-state">
              <div className="part-spinner-ring" />
              <span>Chargement des partenaires...</span>
            </div>
          ) : partners.length === 0 ? (
            <div className="part-empty-state">
              <Icon name="partner" size={40} />
              <h3>{search ? 'Aucun résultat trouvé' : 'Aucun partenaire enregistré'}</h3>
              <p>
                {search
                  ? `Aucun partenaire ne correspond à "${search}".`
                  : 'Cliquez sur "Ajouter un partenaire" pour créer le premier prestataire.'}
              </p>
            </div>
          ) : (
            <table className="part-data-table">
              <thead>
                <tr>
                  <th style={{ width: '34%' }}>ORGANISATION / UTILISATEUR</th>
                  <th style={{ width: '28%' }}>CONTACT / SPÉCIALITÉ</th>
                  <th style={{ width: '20%' }}>PORTEFEUILLE</th>
                  <th style={{ width: '12%' }}>STATUT</th>
                  <th style={{ width: '6%', textAlign: 'right' }}></th>
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => {
                  const initials = getPartnerInitials(p);
                  const isMenuOpen = activeMenuId === p.id;
                  const partnerCode = `PAR-${String(p.id).padStart(3, '0')}`;
                  const orgName = p.raisonSociale || `${p.prenom} ${p.nom}`;

                  return (
                    <tr key={p.id}>
                      {/* Organisation / Utilisateur */}
                      <td>
                        <div className="part-org-cell">
                          <div className="part-org-avatar">{initials}</div>
                          <div className="part-org-details">
                            <span className="part-org-name">{orgName}</span>
                            <span className="part-org-code">{partnerCode}</span>
                          </div>
                        </div>
                      </td>

                      {/* Contact / Spécialité */}
                      <td>
                        <div className="part-contact-cell">
                          <span className="part-contact-name">
                            {p.prenom} {p.nom}
                          </span>
                          <span className="part-contact-sub">{p.email}</span>
                        </div>
                      </td>

                      {/* Portefeuille / Téléphone */}
                      <td>
                        <div className="part-portefeuille-cell">
                          {p.telephone || '—'}
                        </div>
                      </td>

                      {/* Statut Pill (Yellow-gold dot for Actif) */}
                      <td>
                        <span className={`part-status-pill ${p.actif ? 'actif' : 'inactif'}`}>
                          <span className="status-dot" />
                          <span>{p.actif ? 'Actif' : 'Inactif'}</span>
                        </span>
                      </td>

                      {/* Actions Menu */}
                      <td>
                        <div
                          className="part-row-actions-wrap"
                          ref={isMenuOpen ? menuRef : null}
                        >
                          <button
                            type="button"
                            className="part-action-dots-btn"
                            onClick={() => setActiveMenuId(isMenuOpen ? null : p.id)}
                            title="Options"
                            aria-label="Options"
                          >
                            <Icon name="more" size={16} />
                          </button>

                          {isMenuOpen && (
                            <div className="part-actions-dropdown">
                              <button
                                type="button"
                                className="part-actions-dropdown-item"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setModalEdit(p);
                                }}
                              >
                                <Icon name="settings" size={14} />
                                <span>Modifier</span>
                              </button>

                              <button
                                type="button"
                                className="part-actions-dropdown-item"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setModalToggle(p);
                                }}
                              >
                                <Icon name="workflow" size={14} />
                                <span>
                                  {p.actif ? 'Désactiver le compte' : 'Activer le compte'}
                                </span>
                              </button>

                              <button
                                type="button"
                                className="part-actions-dropdown-item"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setModalReset(p);
                                }}
                              >
                                <Icon name="lock" size={14} />
                                <span>Réinitialiser mot de passe</span>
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
        </div>
      </main>

      {/* ── Modals ───────────────────────────────────────────── */}
      {modalCreate && (
        <PartnerModal
          onClose={() => setModalCreate(false)}
          onSaved={handleSaved}
        />
      )}

      {modalEdit && (
        <PartnerModal
          partner={modalEdit}
          onClose={() => setModalEdit(null)}
          onSaved={handleSaved}
        />
      )}

      {modalToggle && (
        <ConfirmToggleModal
          partner={modalToggle}
          onClose={() => setModalToggle(null)}
          onConfirm={handleConfirmToggle}
          loading={toggleLoading}
        />
      )}

      {modalReset && (
        <ResetPasswordModal
          partner={modalReset}
          onClose={() => setModalReset(null)}
          onDone={() => {
            loadPartners();
          }}
        />
      )}
    </div>
  );
}
