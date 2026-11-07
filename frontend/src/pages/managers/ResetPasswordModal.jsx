// src/pages/managers/ResetPasswordModal.jsx
import { useState } from 'react';
import { resetManagerPassword, resendManagerInvitation } from '../../api/managers';
import Icon from '../../components/Icon';

export default function ResetPasswordModal({ manager, onClose, onResetSuccess }) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    setLoading(true);
    setError('');
    try {
      const res = manager.statut === 'Invité' || (!manager.actif && manager.mustChangePassword)
        ? await resendManagerInvitation(manager.id)
        : await resetManagerPassword(manager.id);
      setDone(true);
      if (onResetSuccess) onResetSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Erreur lors de la réinitialisation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mgr-modal-overlay" onClick={onClose}>
      <div className="mgr-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div className="mgr-modal-header">
          <div>
            <div className="mgr-modal-eyebrow">SÉCURITÉ</div>
            <h2 className="mgr-modal-title" style={{ fontSize: 18, textTransform: 'none' }}>
              Réinitialiser le mot de passe
            </h2>
          </div>
          <button className="mgr-modal-close-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="mgr-modal-body">
          {error && <div className="mgr-error-banner">{error}</div>}

          {!done ? (
            <>
              <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
                {manager.statut === 'Invité' || (!manager.actif && manager.mustChangePassword) ? 'Renvoyer une invitation pour le compte manager ' : 'Envoyer un lien de réinitialisation au manager '}
                <strong>{manager.prenom} {manager.nom}</strong> ({manager.email}) ?
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 12.5, color: '#64748b' }}>
                L’utilisateur recevra un lien sécurisé pour définir son propre mot de passe. Aucun mot de passe ne sera communiqué à l’administrateur.
              </p>
            </>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 13.5, color: '#166534', fontWeight: 500 }}>✓ {manager.statut === 'Invité' ? 'Invitation renvoyée.' : 'Lien de réinitialisation envoyé.'}</p>
            </>
          )}
        </div>

        <div className="mgr-modal-footer">
          {!done ? (
            <>
              <button type="button" className="mgr-btn-cancel" onClick={onClose} disabled={loading}>
                Annuler
              </button>
              <button type="button" className="mgr-btn-submit" onClick={handleConfirm} disabled={loading}>
                {loading && <span className="mgr-spinner-ring" style={{ width: 14, height: 14, borderWidth: 2 }} />}
                Confirmer
              </button>
            </>
          ) : (
            <button type="button" className="mgr-btn-submit" onClick={onClose}>
              Fermer
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
