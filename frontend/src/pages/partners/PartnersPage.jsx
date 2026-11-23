import Navbar from '../../components/Navbar';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { fetchPartners, togglePartnerStatus, cancelPartnerInvitation } from '../../api/partners';
import PartnerModal from './PartnerModal';
import ResetPasswordModal from './ResetPasswordModal';
import ProjetsAssociesModal from '../../components/ProjetsAssociesModal';
import { Pagination } from '../../components/ui';
import Icon from '../../components/Icon';
import '../projects/projects.css';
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
  const isManager = (user?.profil || '').toUpperCase() === 'MANAGER';
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterActif, setFilterActif] = useState(null); // null = Tous, true, false
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState(null);

  // Modals
  const [modalCreate, setModalCreate] = useState(false);
  const [modalEdit, setModalEdit] = useState(null);
  const [modalToggle, setModalToggle] = useState(null);
  const [modalReset, setModalReset] = useState(null);
  const [modalProjets, setModalProjets] = useState(null);
  const [toggleLoading, setToggleLoading] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const menuRef = useRef(null);
  const filterRef = useRef(null);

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

  const filterLabel = useMemo(() => {
    if (filterActif === true) return 'Filtre : Actifs';
    if (filterActif === false) return 'Filtre : Inactifs';
    return 'Filtres';
  }, [filterActif]);

  return (
    <div className="projects-page-container">
      <Navbar currentTitle="Partenaires" user={user} onLogout={onLogout} />

      <main className="projects-main-content">
        <div className="projects-header-section">
          <div className="projects-header-titles">
            <h1>Partenaires</h1>
            <p>
              {isManager
                ? 'Partenaires rattachés uniquement aux volets de vos projets.'
                : 'Gérez vos prestataires et leurs volets de collaboration.'}
            </p>
          </div>

          {!isManager && (
            <button
              type="button"
              className="projects-btn-new"
              onClick={() => setModalCreate(true)}
            >
              <Icon name="plus" size={16} />
              <span>Ajouter un partenaire</span>
            </button>
          )}
        </div>

        <div className="projects-toolbar">
          <div className="projects-search-box">
            <span className="search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="projects-toolbar-right">
            <div ref={filterRef} className="projects-filter-wrapper">
              <button
                type="button"
                className="projects-btn-secondary"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
              >
                <Icon name="filter" size={15} />
                <span>{filterLabel}</span>
              </button>

              {showFilterMenu && (
                <div className="projects-filter-menu">
                  <button
                    type="button"
                    className={`projects-filter-item ${filterActif === null ? 'active' : ''}`}
                    onClick={() => {
                      setFilterActif(null);
                      setShowFilterMenu(false);
                    }}
                  >
                    Tous les statuts
                  </button>
                  <button
                    type="button"
                    className={`projects-filter-item ${filterActif === true ? 'active' : ''}`}
                    onClick={() => {
                      setFilterActif(true);
                      setShowFilterMenu(false);
                    }}
                  >
                    Actifs uniquement
                  </button>
                  <button
                    type="button"
                    className={`projects-filter-item ${filterActif === false ? 'active' : ''}`}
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

            <button
              type="button"
              className="projects-btn-secondary"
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
            <div className="projects-empty-state" style={{ marginTop: 0, border: 'none' }}>
              <div className="projects-empty-icon">
                <Icon name="partner" size={28} />
              </div>
              <h3>{search ? 'Aucun résultat trouvé' : 'Aucun partenaire enregistré'}</h3>
              <p>
                {search
                  ? `Aucun partenaire ne correspond à « ${search} ».`
                  : "Vous n'avez pas encore enregistré de partenaire."}
              </p>
              {!search && !isManager && (
                <button
                  type="button"
                  className="projects-btn-new"
                  style={{ margin: '0 auto' }}
                  onClick={() => setModalCreate(true)}
                >
                  <Icon name="plus" size={16} />
                  <span>Ajouter un partenaire</span>
                </button>
              )}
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
                {partners.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((p) => {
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
                            <span className="part-org-code">
                              {partnerCode} • {p.prenom} {p.nom}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Contact / Spécialité */}
                      <td>
                        <div className="part-contact-cell">
                          <span className="part-contact-name">{p.email}</span>
                          {p.telephone && (
                            <span className="part-contact-sub">{p.telephone}</span>
                          )}
                        </div>
                      </td>

                      {/* Portefeuille / Téléphone */}
                      <td>
                        <div className="part-portefeuille-cell">
                          <button
                            type="button"
                            className="assoc-projects-badge-btn"
                            onClick={() => setModalProjets(p)}
                            title="Voir les projets associés"
                          >
                            <Icon name="folder" size={13} />
                            <span>{`Projets associés (${p.nbProjets ?? (p.projets || []).length})`}</span>
                          </button>
                        </div>
                      </td>

                      {/* Statut Pill (Yellow-gold dot for Actif) */}
                      <td>
                        <span className={`part-status-pill ${p.actif ? 'actif' : p.mustChangePassword ? 'invitation' : 'inactif'}`}>
                          <span className="status-dot" />
                          <span>{p.statut || (p.actif ? 'Actif' : p.mustChangePassword ? 'Invité' : 'Désactivé')}</span>
                        </span>
                      </td>

                      {/* Actions Menu */}
                      <td>
                        {isManager ? (
                          <span style={{ color: '#94a3b8', fontSize: 13 }}>—</span>
                        ) : (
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
                                  if (p.statut === 'Invité') cancelPartnerInvitation(p.id).then(loadPartners).catch((err) => alert(err.response?.data?.error || 'Impossible d’annuler l’invitation.'));
                                  else setModalToggle(p);
                                }}
                              >
                                <Icon name="workflow" size={14} />
                                <span>
                                  {p.statut === 'Invité' ? 'Annuler l’invitation' : p.actif ? 'Désactiver le compte' : 'Activer le compte'}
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
                                <span>{p.statut === 'Invité' ? 'Renvoyer l’invitation' : 'Réinitialiser mot de passe'}</span>
                              </button>
                            </div>
                          )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {!loading && partners.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={Math.ceil(partners.length / pageSize)}
              onPageChange={setCurrentPage}
              totalItems={partners.length}
              pageSize={pageSize}
              label="partenaires"
            />
          )}
        </div>
      </main>

      {/* ── Modals ───────────────────────────────────────────── */}
      {modalProjets && (
        <ProjetsAssociesModal
          isOpen={Boolean(modalProjets)}
          onClose={() => setModalProjets(null)}
          entityName={modalProjets.raisonSociale || `${modalProjets.prenom} ${modalProjets.nom}`}
          entityType="partenaire"
          projets={modalProjets.projets || []}
        />
      )}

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
