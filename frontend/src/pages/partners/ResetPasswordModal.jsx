import { useState } from 'react';
import { resetPartnerPassword } from '../../api/partners';
import Icon from '../../components/Icon';

export default function ResetPasswordModal({ partner, onClose, onDone }) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const isInvitation = partner?.statut === 'Invité' || (!partner?.actif && partner?.mustChangePassword);
  const handleAction = async () => {
    setLoading(true);
    setError('');
    try { await resetPartnerPassword(partner.id); setDone(true); onDone?.(); }
    catch (err) { setError(err.response?.data?.error || 'Impossible d’envoyer le lien.'); }
    finally { setLoading(false); }
  };
  return <div className="modal-overlay" onClick={onClose}><div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
    <div className="modal-header"><div className="modal-header-titles"><div className="modal-eyebrow">SÉCURITÉ</div><h2>{isInvitation ? 'Renvoyer l’invitation' : 'Réinitialiser le mot de passe'}</h2></div><button className="modal-close-btn" onClick={onClose} aria-label="Fermer"><Icon name="close" size={18} /></button></div>
    <div className="modal-body">{error && <div className="modal-error-banner">{error}</div>}{done ? <p className="auth-success">{isInvitation ? 'Invitation renvoyée.' : 'Lien de réinitialisation envoyé.'}</p> : <p>Un lien sécurisé sera envoyé à <strong>{partner.email}</strong>. La personne choisira elle-même son mot de passe.</p>}</div>
    <div className="modal-footer">{done ? <button className="btn-modal-submit" onClick={onClose}>Fermer</button> : <><button className="btn-modal-cancel" onClick={onClose} disabled={loading}>Annuler</button><button className="btn-modal-submit" onClick={handleAction} disabled={loading}>{loading ? 'Envoi…' : isInvitation ? 'Renvoyer' : 'Envoyer le lien'}</button></>}</div>
  </div></div>;
}
