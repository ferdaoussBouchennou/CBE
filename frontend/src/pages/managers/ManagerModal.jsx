import { useState, useEffect } from 'react';
import { createManager, updateManager, fetchAvailableProjects } from '../../api/managers';
import Icon from '../../components/Icon';

export default function ManagerModal({ manager, onClose, onSaved }) {
  const isEdit = Boolean(manager?.id);

  const [form, setForm] = useState({
    nom: '',
    prenom: '',
    email: '',
    telephone: '',
    projetId: '',
    motDePasse: ''
  });

  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [createdPassword, setCreatedPassword] = useState('');
  const [createdEmail, setCreatedEmail] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadProjects = async () => {
      setLoadingProjects(true);
      try {
        const res = await fetchAvailableProjects();
        if (mounted && Array.isArray(res.data)) setProjects(res.data);
      } catch (err) {
        console.warn('Impossible de charger les projets:', err);
      } finally {
        if (mounted) setLoadingProjects(false);
      }
    };
    loadProjects();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (isEdit && manager) {
      setForm({
        nom: manager.nom || '',
        prenom: manager.prenom || '',
        email: manager.email || '',
        telephone: manager.telephone || '',
        projetId: manager.projetId || '',
        motDePasse: ''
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
        telephone: form.telephone.trim(),
        projetId: form.projetId ? Number(form.projetId) : null,
        motDePasse: form.motDePasse.trim() || undefined
      };

      if (isEdit) {
        const res = await updateManager(manager.id, payload);
        onSaved(res.data, 'update');
        onClose();
      } else {
        const res = await createManager(payload);
        const saved = res.data;
        if (saved.tempPassword) {
          setCreatedPassword(saved.tempPassword);
          setCreatedEmail(saved.email);
        } else {
          onSaved(saved, 'create');
          onClose();
        }
      }
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Erreur lors de l’enregistrement';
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

  if (createdPassword) {
    return (
      <div className="mgr-modal-overlay" onClick={handleFinish}>
        <div className="mgr-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
          <div className="mgr-modal-header">
            <div>
              <div className="mgr-modal-eyebrow">NOUVEL ÉLÉMENT CRÉÉ</div>
              <h2 className="mgr-modal-title" style={{ textTransform: 'none' }}>Identifiants du Manager</h2>
            </div>
            <button className="mgr-modal-close-btn" onClick={handleFinish} aria-label="Fermer">
              <Icon name="close" size={18} />
            </button>
          </div>

          <div className="mgr-modal-body">
            <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
              Le compte manager a été créé. Un e-mail contenant ces identifiants a été envoyé à {createdEmail}.
            </p>

            <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0', marginTop: 10 }}>
              <div style={{ fontSize: 12, color: '#64748b' }}>Identifiant de connexion :</div>
              <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 14 }}>{createdEmail}</div>
            </div>

            <div className="mgr-temp-pass-card">
              <div>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                  Mot de passe temporaire
                </div>
                <div className="mgr-temp-pass-val">{createdPassword}</div>
              </div>
              <button type="button" className="mgr-btn-copy" onClick={handleCopy}>
                {copied ? 'Copié !' : 'Copier'}
              </button>
            </div>
          </div>

          <div className="mgr-modal-footer">
            <button type="button" className="mgr-btn-submit" onClick={handleFinish}>
              Terminer
            </button>
          </div>
        </div>
      </div>
    );
  }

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
              <label>Projet à assigner</label>
              <select
                value={form.projetId}
                onChange={handleChange('projetId')}
                disabled={loadingProjects}
              >
                <option value="">Sélectionner un projet</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `[${p.code}] ` : ''}{p.nom}
                  </option>
                ))}
              </select>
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

            {!isEdit && (
              <div className="mgr-form-group">
                <label>Mot de passe temporaire (optionnel)</label>
                <input
                  type="text"
                  placeholder="Laisser vide pour générer automatiquement"
                  value={form.motDePasse}
                  onChange={handleChange('motDePasse')}
                />
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  S’il est vide, un mot de passe est généré et envoyé par e-mail avec les identifiants.
                </span>
              </div>
            )}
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
