// src/pages/partners/ResetPasswordModal.jsx
// Modal de réinitialisation du mot de passe d'un partenaire
import { useState } from 'react';
import { resetPartnerPassword } from '../../api/partners';
import Icon from '../../components/Icon';

export default function ResetPasswordModal({ partner, onClose, onDone }) {
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [copied, setCopied]           = useState(false);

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
    <div className="modal-overlay" onClick={!newPassword ? onClose : undefined}>
      <div className="modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>

        {!newPassword ? (
          <>
            {/* ── Confirmation ── */}
            <div className="modal-header">
              <div className="modal-header-titles">
                <div className="modal-eyebrow">SÉCURITÉ</div>
                <h2>Réinitialiser le mot de passe</h2>
              </div>
              <button className="modal-close-btn" onClick={onClose} aria-label="Fermer">
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.6 }}>
                Vous êtes sur le point de générer un <strong>nouveau mot de passe temporaire</strong> pour{' '}
                <strong>{partner.prenom} {partner.nom}</strong>.<br />
                L'ancien mot de passe sera immédiatement invalidé.
              </p>

              {error && (
                <div className="modal-error-banner">{error}</div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn-modal-cancel" onClick={onClose} disabled={loading}>
                Annuler
              </button>
              <button
                className="btn-modal-submit"
                style={{ background: '#d97706' }}
                onClick={handleReset}
                disabled={loading}
              >
                {loading ? 'Réinitialisation...' : 'Réinitialiser'}
              </button>
            </div>
          </>
        ) : (
          <>
            {/* ── Nouveau mot de passe ── */}
            <div className="modal-header">
              <div className="modal-header-titles">
                <div className="modal-eyebrow">MOT DE PASSE RÉINITIALISÉ</div>
                <h2>Nouveau mot de passe temporaire</h2>
              </div>
            </div>

            <div className="modal-body">
              <p style={{ margin: 0, fontSize: 14, color: '#334155' }}>
                Le nouveau mot de passe temporaire de{' '}
                <strong>{partner.prenom} {partner.nom}</strong> est :
              </p>

              <div className="temp-pwd-box">
                <span className="temp-pwd-value">{newPassword}</span>
                <button className="btn-copy-pwd" onClick={handleCopy}>
                  <Icon name={copied ? 'check' : 'file'} size={14} />
                  <span>{copied ? 'Copié !' : 'Copier'}</span>
                </button>
              </div>

              <div className="temp-pwd-notice">
                <strong>Important :</strong> Ce mot de passe expire dans 7 jours.
                Transmettez-le au partenaire — il devra le modifier à sa prochaine connexion.
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn-modal-submit" onClick={onClose}>
                Fermer
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
