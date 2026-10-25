// src/pages/partners/PartnersPage.jsx
// Page principale de gestion des partenaires (liste + actions CRUD)
import { useState, useEffect, useCallback } from 'react';
import { fetchPartners, togglePartnerStatus } from '../../api/partners';
import PartnerModal from './PartnerModal';
import ResetPasswordModal from './ResetPasswordModal';
import './partners.css';

/* ─── Constantes ─── */
const AVATAR_COLORS = [
  '#0a6ed1','#18864b','#7c3aed','#db6f00','#0891b2','#be185d',
  '#1d4ed8','#047857','#6d28d9','#c2410c'
];

function getInitials(prenom, nom) {
  return ((prenom?.[0] || '') + (nom?.[0] || '')).toUpperCase() || '?';
}

function avatarColor(p) {
  const seed = (p.prenom + p.nom).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_COLORS[Math.abs(seed) % AVATAR_COLORS.length];
}

/* ─── Toast ─── */
function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <div className={`part-toast ${toast.type}`}>
      {toast.type === 'success' ? (
        <svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7"/></svg>
      ) : (
        <svg width="16" height="16" fill="none" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/><path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M12 8v4M12 16h.01"/></svg>
      )}
      {toast.message}
    </div>
  );
}

/* ─── Confirm toggle status modal ─── */
function ConfirmToggleModal({ partner, onClose, onConfirm, loading }) {
  const deactivate = partner.actif;
  return (
    <div className="part-modal-overlay" onClick={onClose}>
      <div className="part-confirm-modal" onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div style={{
            width: 40, height: 40, borderRadius: '50%',
            background: deactivate ? '#fee2e2' : '#d1fae5',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            {deactivate ? (
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="#991b1b" strokeWidth="2" strokeLinecap="round" d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636"/></svg>
            ) : (
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="#065f46" strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7"/></svg>
            )}
          </div>
          <h3 style={{ margin: 0 }}>
            {deactivate ? 'Désactiver le partenaire' : 'Réactiver le partenaire'}
          </h3>
        </div>
        <p>
          {deactivate
            ? <>Voulez-vous désactiver le compte de <strong>{partner.prenom} {partner.nom}</strong> ? Il ne pourra plus se connecter à la plateforme.</>
            : <>Voulez-vous réactiver le compte de <strong>{partner.prenom} {partner.nom}</strong> ? Il pourra à nouveau se connecter.</>
          }
        </p>
        <div className="part-confirm-btns">
          <button className="part-btn-cancel" onClick={onClose} disabled={loading}>Annuler</button>
          <button
            className="part-btn-submit"
            style={{ background: deactivate ? '#c73535' : '#18864b' }}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading
              ? <span style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,.4)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin .6s linear infinite' }} />
              : null}
            {deactivate ? 'Désactiver' : 'Réactiver'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Composant principal ─── */
export default function PartnersPage({ user, onLogout }) {
  const [partners, setPartners]         = useState([]);
  const [loading, setLoading]           = useState(true);
  const [search, setSearch]             = useState('');
  const [filterActif, setFilterActif]   = useState(null); // null = tous, true, false
  const [toast, setToast]               = useState(null);

  // Modaux
  const [modalCreate, setModalCreate]   = useState(false);
  const [modalEdit, setModalEdit]       = useState(null);   // partner object
  const [modalToggle, setModalToggle]   = useState(null);   // partner object
  const [modalReset, setModalReset]     = useState(null);   // partner object
  const [toggleLoading, setToggleLoading] = useState(false);

  /* ─── Toast helper ─── */
  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  /* ─── Chargement ─── */
  const loadPartners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPartners(search, filterActif);
      setPartners(res.data || []);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Impossible de charger les partenaires.');
    } finally {
      setLoading(false);
    }
  }, [search, filterActif, showToast]);

  useEffect(() => {
    const delay = setTimeout(loadPartners, 350);
    return () => clearTimeout(delay);
  }, [loadPartners]);

  /* ─── Toggle statut ─── */
  const handleToggle = async () => {
    if (!modalToggle) return;
    setToggleLoading(true);
    try {
      await togglePartnerStatus(modalToggle.id, !modalToggle.actif);
      showToast('success', `Partenaire ${!modalToggle.actif ? 'réactivé' : 'désactivé'} avec succès.`);
      setModalToggle(null);
      loadPartners();
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Erreur lors du changement de statut.');
    } finally {
      setToggleLoading(false);
    }
  };

  /* ─── Après sauvegarde modale ─── */
  const handleSaved = (_, action) => {
    if (action === 'create') showToast('success', 'Partenaire créé avec succès.');
    if (action === 'update') showToast('success', 'Partenaire mis à jour avec succès.');
    loadPartners();
  };

  /* ─── Stats calculées ─── */
  const total   = partners.length;
  const actifs  = partners.filter(p => p.actif).length;
  const inactifs = total - actifs;

  // Initiales pour l'avatar de l'utilisateur connecté
  const userInitials = ((user?.prenom?.[0] || '') + (user?.nom?.[0] || '')).toUpperCase() || 'U';

  /* ─── Render ─── */
  return (
    <div className="part-page">
      {/* ── Header ── */}
      <header className="part-header">
        <div className="part-header-left">
          <span className="part-header-logo">CBE</span>
          <span className="part-header-sep">|</span>
          <span className="part-header-title">Gestion des Partenaires</span>
        </div>
        <div className="part-header-right">
          <div className="part-user-badge">
            <div className="part-avatar">{userInitials}</div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{user?.prenom} {user?.nom}</div>
              <div style={{ fontSize: 11, color: '#63758a' }}>{user?.role} · {user?.profil}</div>
            </div>
          </div>
          <button className="part-logout-btn" onClick={onLogout}>
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" style={{ marginRight: 4, verticalAlign: 'middle' }}>
              <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
            </svg>
            Déconnexion
          </button>
        </div>
      </header>

      {/* ── Content ── */}
      <main className="part-content">
        {/* Breadcrumb */}
        <div className="part-breadcrumb">Entreprise › Répertoire</div>

        {/* Title row */}
        <div className="part-title-row">
          <div>
            <h1>Partenaires</h1>
            <p>Gérez vos prestataires et leurs accès à la plateforme CBE.</p>
          </div>
          <button className="part-add-btn" onClick={() => setModalCreate(true)}>
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24">
              <path stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" d="M12 5v14M5 12h14"/>
            </svg>
            Ajouter un partenaire
          </button>
        </div>

        {/* Stats strip */}
        <div className="part-stats">
          <div className="part-stat-card">
            <div className="label">Total</div>
            <div className="value">{total}</div>
          </div>
          <div className="part-stat-card green">
            <div className="label">Actifs</div>
            <div className="value">{actifs}</div>
          </div>
          <div className="part-stat-card red">
            <div className="label">Inactifs</div>
            <div className="value">{inactifs}</div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="part-toolbar">
          <div className="part-search-wrap">
            <svg width="15" height="15" fill="none" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2"/>
              <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="m21 21-4.35-4.35"/>
            </svg>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher par nom, email, société…"
            />
          </div>

          <div className="part-filter-tabs">
            <button className={`part-tab ${filterActif === null ? 'active' : ''}`} onClick={() => setFilterActif(null)}>
              Tous
            </button>
            <button className={`part-tab ${filterActif === true ? 'active' : ''}`} onClick={() => setFilterActif(true)}>
              Actifs
            </button>
            <button className={`part-tab ${filterActif === false ? 'active' : ''}`} onClick={() => setFilterActif(false)}>
              Inactifs
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="part-table-wrap">
          {loading ? (
            <div className="part-loading">
              <div className="part-spinner" />
              Chargement des partenaires…
            </div>
          ) : partners.length === 0 ? (
            <div className="part-empty">
              <svg width="48" height="48" fill="none" viewBox="0 0 24 24">
                <path stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <h3>{search ? 'Aucun résultat trouvé' : 'Aucun partenaire'}</h3>
              <p>{search ? `Aucun partenaire ne correspond à "${search}".` : 'Ajoutez votre premier partenaire en cliquant sur le bouton ci-dessus.'}</p>
            </div>
          ) : (
            <table className="part-table">
              <thead>
                <tr>
                  <th>Organisation / Utilisateur</th>
                  <th>Email</th>
                  <th>Téléphone</th>
                  <th>Statut</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {partners.map(p => (
                  <tr key={p.id}>
                    {/* Org / Utilisateur */}
                    <td>
                      <div className="part-table-info">
                        <div className="part-table-avatar" style={{ background: avatarColor(p) }}>
                          {getInitials(p.prenom, p.nom)}
                        </div>
                        <div>
                          <div className="part-table-name">{p.prenom} {p.nom}</div>
                          <div className="part-table-meta">{p.raisonSociale}</div>
                        </div>
                      </div>
                    </td>

                    {/* Email */}
                    <td style={{ color: '#0a6ed1', fontSize: 13 }}>{p.email}</td>

                    {/* Téléphone */}
                    <td style={{ fontSize: 13, color: '#63758a' }}>{p.telephone || '—'}</td>

                    {/* Statut */}
                    <td>
                      <span className={`part-badge ${p.actif ? 'actif' : 'inactif'}`}>
                        <span className="part-badge-dot" />
                        {p.actif ? 'Actif' : 'Inactif'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td>
                      <div className="part-actions-cell" style={{ justifyContent: 'flex-end' }}>
                        {/* Modifier */}
                        <button
                          className="part-icon-btn"
                          title="Modifier"
                          onClick={() => setModalEdit(p)}
                        >
                          <svg width="14" height="14" fill="none" viewBox="0 0 24 24">
                            <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                          </svg>
                        </button>

                        {/* Réinitialiser mdp */}
                        <button
                          className="part-icon-btn warning"
                          title="Réinitialiser le mot de passe"
                          onClick={() => setModalReset(p)}
                        >
                          <svg width="14" height="14" fill="none" viewBox="0 0 24 24">
                            <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M15 7a5 5 0 0 1 0 10H9M9 17l-3-3 3-3"/>
                          </svg>
                        </button>

                        {/* Activer / Désactiver */}
                        <button
                          className={`part-icon-btn ${p.actif ? 'danger' : 'success'}`}
                          title={p.actif ? 'Désactiver' : 'Réactiver'}
                          onClick={() => setModalToggle(p)}
                        >
                          {p.actif ? (
                            <svg width="14" height="14" fill="none" viewBox="0 0 24 24">
                              <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636"/>
                            </svg>
                          ) : (
                            <svg width="14" height="14" fill="none" viewBox="0 0 24 24">
                              <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7"/>
                            </svg>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer count */}
        {!loading && partners.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 13, color: '#63758a', textAlign: 'right' }}>
            {partners.length} partenaire{partners.length > 1 ? 's' : ''} affiché{partners.length > 1 ? 's' : ''}
          </div>
        )}
      </main>

      {/* ── Modaux ── */}
      {modalCreate && (
        <PartnerModal
          partner={null}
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
          onConfirm={handleToggle}
          loading={toggleLoading}
        />
      )}

      {modalReset && (
        <ResetPasswordModal
          partner={modalReset}
          onClose={() => setModalReset(null)}
          onDone={() => showToast('success', 'Mot de passe réinitialisé avec succès.')}
        />
      )}

      {/* ── Toast ── */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
