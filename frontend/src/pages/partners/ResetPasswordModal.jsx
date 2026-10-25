// src/pages/partners/ResetPasswordModal.jsx
// Modal de réinitialisation du mot de passe d'un partenaire
import { useState } from 'react';
import { resetPartnerPassword } from '../../api/partners';

export default function ResetPasswordModal({ partner, onClose, onDone }) {
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [copied, setCopied]         = useState(false);

  const handleReset = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await resetPartnerPassword(partner.id);
      setNewPassword(res.data.tempPassword || '');
      onDone?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Erreur lors de la réinitialisation.');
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
    <div className="part-modal-overlay" onClick={!newPassword ? onClose : undefined}>
      <div className="part-confirm-modal" onClick={e => e.stopPropagation()}>
        {!newPassword ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="18" height="18" fill="none" viewBox="0 0 24 24">
                  <path stroke="#92400e" strokeWidth="2" strokeLinecap="round" d="M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                </svg>
              </div>
              <div>
                <h3 style={{ margin: 0 }}>Réinitialiser le mot de passe</h3>
              </div>
            </div>
            <p>
              Vous êtes sur le point de générer un <strong>nouveau mot de passe temporaire</strong> pour{' '}
              <strong>{partner.prenom} {partner.nom}</strong>.<br />
              L'ancien mot de passe sera immédiatement invalidé.
            </p>

            {error && (
              <div className="part-alert error" style={{ marginBottom: 16 }}>
                {error}
              </div>
            )}

            <div className="part-confirm-btns">
              <button className="part-btn-cancel" onClick={onClose} disabled={loading}>
                Annuler
              </button>
              <button
                className="part-btn-submit"
                style={{ background: '#d97706' }}
                onClick={handleReset}
                disabled={loading}
              >
                {loading ? (
                  <span style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,.4)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin .6s linear infinite' }} />
                ) : null}
                Réinitialiser
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#d1fae5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="18" height="18" fill="none" viewBox="0 0 24 24">
                  <path stroke="#065f46" strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7"/>
                </svg>
              </div>
              <div>
                <h3 style={{ margin: 0 }}>Mot de passe réinitialisé</h3>
              </div>
            </div>
            <p>
              Le nouveau mot de passe temporaire de <strong>{partner.prenom} {partner.nom}</strong> est :
            </p>
            <div className="part-password-box">
              <div className="pw-label">🔑 Nouveau mot de passe temporaire</div>
              <div className="pw-value">{newPassword}</div>
              <button className="part-copy-btn" onClick={handleCopy}>
                {copied ? '✓ Copié !' : 'Copier'}
              </button>
            </div>
            <div className="part-confirm-btns" style={{ marginTop: 20 }}>
              <button className="part-btn-submit" onClick={onClose}>
                Fermer
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
