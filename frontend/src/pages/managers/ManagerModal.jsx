import { useState, useEffect } from 'react';
import { createManager, updateManager } from '../../api/managers';
import Icon from '../../components/Icon';

export default function ManagerModal({ manager, onClose, onSaved }) {
  const isEdit = Boolean(manager?.id);

  const [form, setForm] = useState({
    nom: '',
    prenom: '',
    email: '',
    telephone: ''
  });

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  useEffect(() => {
    if (isEdit && manager) {
      setForm({
        nom: manager.nom || '',
        prenom: manager.prenom || '',
        email: manager.email || '',
        telephone: manager.telephone || ''
      });
    }
  }, [manager, isEdit]);

  const validate = () => {
    const e = {};
    if (!form.prenom.trim()) e.prenom = 'Prénom obligatoire';
    if (!form.nom.trim()) e.nom = 'Nom obligatoire';
    if (!form.email.trim()) e.email = 'Email obligatoire';
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = 'Format d’email invalide';
    return e;
  };

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setApiError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }

    setLoading(true);
    setApiError('');

    try {
      const payload = {
        nom: form.nom.trim(),
        prenom: form.prenom.trim(),
        email: form.email.trim(),
        telephone: form.telephone.trim()
      };

      if (isEdit) {
        const res = await updateManager(manager.id, payload);
        onSaved(res.data, 'update');
        onClose();
      } else {
        const res = await createManager(payload);
        onSaved(res.data, 'create');
        onClose();
      }
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Erreur lors de l’enregistrement';
      setApiError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mgr-modal-overlay" onClick={onClose}>
      <div className="mgr-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="mgr-modal-header">
          <div>
            <div className="mgr-modal-eyebrow">
              {isEdit ? 'MODIFIER ÉLÉMENT' : 'NOUVEL ÉLÉMENT'}
            </div>
            <h2 className="mgr-modal-title">Manager</h2>
          </div>
          <button className="mgr-modal-close-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mgr-modal-body">
            {apiError && <div className="mgr-error-banner">{apiError}</div>}

            <div className="mgr-form-row">
              <div className="mgr-form-group">
                <label>Prénom <span className="required">*</span></label>
                <input
                  type="text"
                  placeholder="Ex: Sarah"
                  value={form.prenom}
                  onChange={handleChange('prenom')}
                  required
                />
                {errors.prenom && <span style={{ color: '#dc2626', fontSize: 12 }}>{errors.prenom}</span>}
              </div>
              <div className="mgr-form-group">
                <label>Nom <span className="required">*</span></label>
                <input
                  type="text"
                  placeholder="Ex: Amrani"
                  value={form.nom}
                  onChange={handleChange('nom')}
                  required
                />
                {errors.nom && <span style={{ color: '#dc2626', fontSize: 12 }}>{errors.nom}</span>}
              </div>
            </div>

            <div className="mgr-form-group">
              <label>Email professionnel <span className="required">*</span></label>
              <input
                type="email"
                placeholder="Ex: sarah.amrani@cbe.ma"
                value={form.email}
                onChange={handleChange('email')}
                required
              />
              {errors.email && <span style={{ color: '#dc2626', fontSize: 12 }}>{errors.email}</span>}
            </div>

            <div className="mgr-form-group">
              <label>Numéro de téléphone</label>
              <input
                type="tel"
                placeholder="Ex: +212 6 12 34 56 78"
                value={form.telephone}
                onChange={handleChange('telephone')}
              />
            </div>

            {!isEdit && <p className="mgr-form-hint">Un email d’invitation permettra au manager de définir son mot de passe.</p>}
          </div>

          <div className="mgr-modal-footer">
            <button type="button" className="mgr-btn-cancel" onClick={onClose} disabled={loading}>
              Annuler
            </button>
            <button type="submit" className="mgr-btn-submit" disabled={loading}>
              {loading && <span className="mgr-spinner-ring" style={{ width: 14, height: 14, borderWidth: 2 }} />}
              {isEdit ? 'Enregistrer' : 'Créer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
