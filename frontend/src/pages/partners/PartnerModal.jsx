// src/pages/partners/PartnerModal.jsx
// Modal de création / modification d'un partenaire
import { useState, useEffect } from 'react';
import { createPartner, updatePartner } from '../../api/partners';

const AVATAR_COLORS = [
  '#0a6ed1','#18864b','#7c3aed','#db6f00','#0891b2','#be185d'
];

function getInitials(prenom, nom) {
  return ((prenom?.[0] || '') + (nom?.[0] || '')).toUpperCase() || '?';
}

export default function PartnerModal({ partner, onClose, onSaved }) {
  const isEdit = Boolean(partner?.id);

  const [form, setForm] = useState({
    email: '',
    nom: '',
    prenom: '',
    telephone: '',
    raisonSociale: '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [createdPassword, setCreatedPassword] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isEdit && partner) {
      setForm({
        email:        partner.email        || '',
        nom:          partner.nom          || '',
        prenom:       partner.prenom       || '',
        telephone:    partner.telephone    || '',
        raisonSociale:partner.raisonSociale|| '',
      });
    }
  }, [partner, isEdit]);

  const validate = () => {
    const e = {};
    if (!form.email.trim())         e.email = 'Email obligatoire';
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = 'Email invalide';
    if (!form.nom.trim())           e.nom = 'Nom obligatoire';
    if (!form.prenom.trim())        e.prenom = 'Prénom obligatoire';
    if (!form.raisonSociale.trim()) e.raisonSociale = 'Raison sociale obligatoire';
    return e;
  };

  const handleChange = (field) => (e) => {
    setForm(prev => ({ ...prev, [field]: e.target.value }));
    setErrors(prev => ({ ...prev, [field]: '' }));
    setApiError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    setApiError('');
    try {
      let saved;
      if (isEdit) {
        const res = await updatePartner(partner.id, form);
        saved = res.data;
        onSaved(saved, 'update');
        onClose();
      } else {
        const res = await createPartner(form);
        saved = res.data;
        // Afficher le mot de passe temporaire avant de fermer
        if (saved.tempPassword) {
          setCreatedPassword(saved.tempPassword);
        } else {
          onSaved(saved, 'create');
          onClose();
        }
      }
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Erreur inattendue';
      setApiError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(createdPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFinish = () => {
    // notifier le parent après avoir affiché le mdp
    onSaved(null, 'create');
    onClose();
  };

  // ── Si un partenaire vient d'être créé, montrer le mdp temporaire ──
  if (createdPassword) {
    return (
      <div className="part-modal-overlay" onClick={handleFinish}>
        <div className="part-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
          <div className="part-modal-header">
            <div>
              <div className="part-modal-label">Partenaire créé</div>
              <h2>Identifiants générés</h2>
            </div>
          </div>
          <div className="part-modal-divider" />
          <div className="part-modal-body">
            <div className="part-alert success">
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M5 13l4 4L19 7"/></svg>
              Le compte partenaire a été créé avec succès.
            </div>
            <p style={{ fontSize: 14, color: '#63758a', marginBottom: 8 }}>
              Communiquez ce mot de passe temporaire au partenaire. Il devra le changer à sa première connexion.
            </p>
            <div className="part-password-box">
              <div className="pw-label">🔑 Mot de passe temporaire</div>
              <div className="pw-value">{createdPassword}</div>
              <button className="part-copy-btn" onClick={handleCopy}>
                {copied ? '✓ Copié !' : 'Copier'}
              </button>
            </div>
          </div>
          <div className="part-modal-footer">
            <button className="part-btn-submit" onClick={handleFinish}>
              Terminer
            </button>
          </div>
        </div>
      </div>
    );
  }

  const avatarColor = AVATAR_COLORS[Math.abs((form.prenom + form.nom).split('').reduce((a,c) => a + c.charCodeAt(0), 0)) % AVATAR_COLORS.length];

  return (
    <div className="part-modal-overlay" onClick={onClose}>
      <div className="part-modal" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="part-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {(form.nom || form.prenom) && (
              <div className="part-table-avatar" style={{ background: avatarColor, width: 44, height: 44, fontSize: 16 }}>
                {getInitials(form.prenom, form.nom)}
              </div>
            )}
            <div>
              <div className="part-modal-label">{isEdit ? 'Modifier' : 'Nouveau'} partenaire</div>
              <h2>{isEdit ? `${partner.prenom} ${partner.nom}` : 'Créer un partenaire'}</h2>
            </div>
          </div>
          <button className="part-modal-close" onClick={onClose} aria-label="Fermer">
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24">
              <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div className="part-modal-divider" />

        {/* Body */}
        <form onSubmit={handleSubmit} noValidate>
          <div className="part-modal-body">
            {apiError && (
              <div className="part-alert error">
                <svg width="16" height="16" fill="none" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                  <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M12 8v4M12 16h.01"/>
                </svg>
                {apiError}
              </div>
            )}

            {!isEdit && (
              <div className="part-alert info" style={{ marginBottom: 16 }}>
                <svg width="16" height="16" fill="none" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                  <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M12 16v-4M12 8h.01"/>
                </svg>
                Un mot de passe temporaire sera généré automatiquement. Le partenaire devra le changer à sa première connexion.
              </div>
            )}

            <div className="part-form-grid">
              {/* Prénom */}
              <div className="part-field">
                <label>Prénom <span>*</span></label>
                <input
                  type="text"
                  value={form.prenom}
                  onChange={handleChange('prenom')}
                  placeholder="Ex : Mehdi"
                  className={errors.prenom ? 'error' : ''}
                  autoFocus={!isEdit}
                />
                {errors.prenom && <span className="err-msg">{errors.prenom}</span>}
              </div>

              {/* Nom */}
              <div className="part-field">
                <label>Nom <span>*</span></label>
                <input
                  type="text"
                  value={form.nom}
                  onChange={handleChange('nom')}
                  placeholder="Ex : Bennani"
                  className={errors.nom ? 'error' : ''}
                />
                {errors.nom && <span className="err-msg">{errors.nom}</span>}
              </div>

              {/* Email */}
              <div className="part-field full">
                <label>Email <span>*</span></label>
                <input
                  type="email"
                  value={form.email}
                  onChange={handleChange('email')}
                  placeholder="contact@exemple.ma"
                  className={errors.email ? 'error' : ''}
                />
                {errors.email && <span className="err-msg">{errors.email}</span>}
              </div>

              {/* Raison sociale */}
              <div className="part-field full">
                <label>Raison sociale <span>*</span></label>
                <input
                  type="text"
                  value={form.raisonSociale}
                  onChange={handleChange('raisonSociale')}
                  placeholder="Ex : Studio Design Maroc SARL"
                  className={errors.raisonSociale ? 'error' : ''}
                />
                {errors.raisonSociale && <span className="err-msg">{errors.raisonSociale}</span>}
              </div>

              {/* Téléphone */}
              <div className="part-field full">
                <label>Téléphone <span style={{ color: '#63758a', fontSize: 11, fontWeight: 400 }}>(optionnel)</span></label>
                <input
                  type="tel"
                  value={form.telephone}
                  onChange={handleChange('telephone')}
                  placeholder="+212 6XX XXX XXX"
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="part-modal-footer">
            <button type="button" className="part-btn-cancel" onClick={onClose} disabled={loading}>
              Annuler
            </button>
            <button type="submit" className="part-btn-submit" disabled={loading}>
              {loading ? (
                <>
                  <span style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,.4)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin .6s linear infinite' }} />
                  {isEdit ? 'Mise à jour…' : 'Création…'}
                </>
              ) : (
                isEdit ? 'Enregistrer' : 'Créer le partenaire'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
