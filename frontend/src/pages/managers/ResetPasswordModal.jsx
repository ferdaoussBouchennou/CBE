// src/pages/managers/ResetPasswordModal.jsx
import { useState } from 'react';
import { resetManagerPassword } from '../../api/managers';
import Icon from '../../components/Icon';

export default function ResetPasswordModal({ manager, onClose, onResetSuccess }) {
  const [loading, setLoading] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await resetManagerPassword(manager.id);
      setNewPassword(res.data.tempPassword || '******');
      if (onResetSuccess) onResetSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Erreur lors de la réinitialisation');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(newPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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

          {!newPassword ? (
            <>
              <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
                Voulez-vous générer un nouveau mot de passe temporaire pour le manager{' '}
                <strong>{manager.prenom} {manager.nom}</strong> ({manager.email}) ?
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 12.5, color: '#64748b' }}>
                L'ancien mot de passe deviendra immédiatement invalide et un nouvel email contenant les identifiants lui sera envoyé.
              </p>
            </>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 13.5, color: '#166534', fontWeight: 500 }}>
                ✓ Mot de passe réinitialisé avec succès !
              </p>
              <div className="mgr-temp-pass-card">
                <div>
                  <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                    Nouveau mot de passe
                  </div>
                  <div className="mgr-temp-pass-val">{newPassword}</div>
                </div>
                <button type="button" className="mgr-btn-copy" onClick={handleCopy}>
                  {copied ? 'Copié !' : 'Copier'}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="mgr-modal-footer">
          {!newPassword ? (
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
