// src/pages/partners/PartnerModal.jsx
// Modal de création / modification d'un partenaire
import { useState, useEffect } from 'react';
import { createPartner, updatePartner } from '../../api/partners';
import { fetchAvailableProjects } from '../../api/managers';
import Icon from '../../components/Icon';

export default function PartnerModal({ partner, onClose, onSaved }) {
  const isEdit = Boolean(partner?.id);

  const [form, setForm] = useState({
    email: '',
    nom: '',
    prenom: '',
    telephone: '',
    raisonSociale: '',
    projetId: '',
    motDePasse: ''
  });
  const [projects, setProjects] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [createdPassword, setCreatedPassword] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchAvailableProjects()
      .then((res) => {
        if (mounted && Array.isArray(res.data)) setProjects(res.data);
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (isEdit && partner) {
      setForm({
        email:         partner.email         || '',
        nom:           partner.nom           || '',
        prenom:        partner.prenom        || '',
        telephone:     partner.telephone     || '',
        raisonSociale: partner.raisonSociale || '',
        projetId:      '',
        motDePasse:    ''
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
      if (isEdit) {
        const res = await updatePartner(partner.id, form);
        onSaved(res.data, 'update');
        onClose();
      } else {
        const payload = {
          ...form,
          projetId: form.projetId ? Number(form.projetId) : null,
          motDePasse: form.motDePasse.trim() || undefined
        };
        const res = await createPartner(payload);
        const saved = res.data;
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
    onSaved(null, 'create');
    onClose();
  };

  // ── Affichage du mot de passe après création ──────────────────
  if (createdPassword) {
    return (
      <div className="modal-overlay" onClick={handleFinish}>
        <div className="modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
          <div className="modal-header">
            <div className="modal-header-titles">
              <div className="modal-eyebrow">PARTENAIRE CRÉÉ</div>
              <h2>Identifiants générés</h2>
            </div>
          </div>

          <div className="modal-body">
            <p style={{ margin: 0, fontSize: 14, color: '#334155' }}>
              Le compte partenaire a été créé. Un e-mail contenant ces identifiants a été envoyé.
            </p>

            <div className="temp-pwd-box">
              <span className="temp-pwd-value">{createdPassword}</span>
              <button className="btn-copy-pwd" onClick={handleCopy}>
                <Icon name={copied ? 'check' : 'file'} size={14} />
                <span>{copied ? 'Copié !' : 'Copier'}</span>
              </button>
            </div>

            <div className="temp-pwd-notice">
              <strong>Important :</strong> Ce mot de passe expire dans 7 jours. Le partenaire
              devra obligatoirement le modifier lors de sa première connexion.
            </div>
          </div>

          <div className="modal-footer">
            <button className="btn-modal-submit" onClick={handleFinish}>
              Terminer
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Formulaire principal ──────────────────────────────────────
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="modal-header-titles">
            <div className="modal-eyebrow">
              {isEdit ? 'MODIFIER ÉLÉMENT' : 'NOUVEL ÉLÉMENT'}
            </div>
            <h2>Partenaire</h2>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {/* Error banner */}
            {apiError && (
              <div className="modal-error-banner">{apiError}</div>
            )}

            {/* Info — création seulement */}
            {/* Raison sociale */}
            <div className="form-group">
              <label>
                Raison sociale / Organisation <span className="required">*</span>
              </label>
              <input
                type="text"
                placeholder="Ex : Studio Design Maroc SARL"
                value={form.raisonSociale}
                onChange={handleChange('raisonSociale')}
                style={errors.raisonSociale ? { borderColor: '#dc2626' } : {}}
                autoFocus={!isEdit}
              />
              {errors.raisonSociale && (
                <span style={{ fontSize: 12, color: '#dc2626' }}>{errors.raisonSociale}</span>
              )}
            </div>

            {/* Prénom & Nom */}
            <div className="form-row">
              <div className="form-group">
                <label>
                  Prénom du contact <span className="required">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex : Mehdi"
                  value={form.prenom}
                  onChange={handleChange('prenom')}
                  style={errors.prenom ? { borderColor: '#dc2626' } : {}}
                />
                {errors.prenom && (
                  <span style={{ fontSize: 12, color: '#dc2626' }}>{errors.prenom}</span>
                )}
              </div>

              <div className="form-group">
                <label>
                  Nom du contact <span className="required">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex : Bennani"
                  value={form.nom}
                  onChange={handleChange('nom')}
                  style={errors.nom ? { borderColor: '#dc2626' } : {}}
                />
                {errors.nom && (
                  <span style={{ fontSize: 12, color: '#dc2626' }}>{errors.nom}</span>
                )}
              </div>
            </div>

            {/* Email */}
            <div className="form-group">
              <label>
                Email professionnel <span className="required">*</span>
              </label>
              <input
                type="email"
                placeholder="contact@exemple.ma"
                value={form.email}
                onChange={handleChange('email')}
                style={errors.email ? { borderColor: '#dc2626' } : {}}
              />
              {errors.email && (
                <span style={{ fontSize: 12, color: '#dc2626' }}>{errors.email}</span>
              )}
            </div>

            <div className="form-group">
              <label>Projet à assigner</label>
              <select value={form.projetId} onChange={handleChange('projetId')}>
                <option value="">Sélectionner un projet</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `[${p.code}] ` : ''}{p.nom}
                  </option>
                ))}
              </select>
            </div>

            {/* Téléphone */}
            <div className="form-group">
              <label>Numéro de téléphone</label>
              <input
                type="tel"
                placeholder="+212 6XX XXX XXX"
                value={form.telephone}
                onChange={handleChange('telephone')}
              />
            </div>

            {!isEdit && (
              <div className="form-group">
                <label>Mot de passe temporaire (optionnel)</label>
                <input
                  type="text"
                  placeholder="Laisser vide pour générer automatiquement"
                  value={form.motDePasse}
                  onChange={handleChange('motDePasse')}
                />
                <span className="form-help">
                  S’il est vide, un mot de passe est généré et envoyé par e-mail avec les identifiants.
                </span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="modal-footer">
            <button
              type="button"
              className="btn-modal-cancel"
              onClick={onClose}
              disabled={loading}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="btn-modal-submit"
              disabled={loading}
            >
              {loading ? 'En cours...' : isEdit ? 'Enregistrer' : 'Créer le partenaire'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
