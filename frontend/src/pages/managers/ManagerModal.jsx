// src/pages/managers/ManagerModal.jsx
import { useState, useEffect } from 'react';
import { createManager, updateManager, fetchAvailableProjects } from '../../api/managers';
import Icon from '../../components/Icon';

export default function ManagerModal({ manager, currentUser, onClose, onSaved }) {
  const isEdit = Boolean(manager?.id);

  const [form, setForm] = useState({
    intitule: '',
    nom: '',
    prenom: '',
    email: '',
    telephone: '',
    projetId: '',
    responsable: currentUser ? `${currentUser.prenom || ''} ${currentUser.nom || ''}`.trim() : 'Nadia El Mansouri',
    description: '',
    dateEcheance: '',
    priorite: 'Normale',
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
  const [showAdvancedAccount, setShowAdvancedAccount] = useState(false);

  // Charger les projets existants pour le select
  useEffect(() => {
    let mounted = true;
    const loadProjects = async () => {
      setLoadingProjects(true);
      try {
        const res = await fetchAvailableProjects();
        if (mounted && Array.isArray(res.data)) {
          setProjects(res.data);
        }
      } catch (err) {
        console.warn('Impossible de charger les projets:', err);
      } finally {
        if (mounted) setLoadingProjects(false);
      }
    };
    loadProjects();
    return () => { mounted = false; };
  }, []);

  // Remplissage en mode édition
  useEffect(() => {
    if (isEdit && manager) {
      const fullName = `${manager.prenom || ''} ${manager.nom || ''}`.trim();
      setForm({
        intitule: fullName,
        nom: manager.nom || '',
        prenom: manager.prenom || '',
        email: manager.email || '',
        telephone: manager.telephone || '',
        projetId: manager.projetId || '',
        responsable: manager.responsable || (currentUser ? `${currentUser.prenom || ''} ${currentUser.nom || ''}`.trim() : 'Nadia El Mansouri'),
        description: manager.description || '',
        dateEcheance: manager.dateEcheance || '',
        priorite: manager.priorite || 'Normale',
        motDePasse: ''
      });
      setShowAdvancedAccount(true);
    }
  }, [manager, isEdit, currentUser]);

  const validate = () => {
    const e = {};
    if (!form.intitule.trim() && !form.nom.trim()) {
      e.intitule = 'Nom du manager obligatoire';
    }
    if (form.email && !/\S+@\S+\.\S+/.test(form.email)) {
      e.email = 'Format d’email invalide';
    }
    return e;
  };

  const handleChange = (field) => (e) => {
    const val = e.target.value;
    setForm(prev => {
      const updated = { ...prev, [field]: val };
      // Si l'utilisateur tape dans intitule et que nom/prenom sont vides
      if (field === 'intitule') {
        const parts = val.trim().split(/\s+/);
        if (parts.length > 1) {
          updated.prenom = parts[0];
          updated.nom = parts.slice(1).join(' ');
        } else {
          updated.prenom = val.trim();
          updated.nom = 'Manager';
        }
      }
      return updated;
    });
    setErrors(prev => ({ ...prev, [field]: '' }));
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
        ...form,
        projetId: form.projetId ? Number(form.projetId) : null,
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

  // ── Affichage après création : Mot de passe temporaire ──
  if (createdPassword) {
    return (
      <div className="mgr-modal-overlay" onClick={handleFinish}>
        <div className="mgr-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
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
              Le compte manager a été créé avec succès. Un e-mail d’invitation a été envoyé avec ces identifiants de première connexion :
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

            <p style={{ margin: '8px 0 0', fontSize: 12, color: '#94a3b8' }}>
              Ce mot de passe expire dans 7 jours. Le manager devra le modifier à sa première connexion.
            </p>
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

  // ── Formulaire de création / édition fidèle à la maquette ──
  return (
    <div className="mgr-modal-overlay" onClick={onClose}>
      <div className="mgr-modal-card" onClick={e => e.stopPropagation()}>
        {/* Header fidèle à la maquette */}
        <div className="mgr-modal-header">
          <div>
            <div className="mgr-modal-eyebrow">
              {isEdit ? 'MODIFIER ÉLÉMENT' : 'NOUVEL ÉLÉMENT'}
            </div>
            <h2 className="mgr-modal-title">
              {isEdit ? 'Modifier le manager' : 'manager'}
            </h2>
          </div>
          <button className="mgr-modal-close-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mgr-modal-body">
            {apiError && <div className="mgr-error-banner">{apiError}</div>}

            {/* Intitulé */}
            <div className="mgr-form-group">
              <label>
                Intitulé <span className="required">*</span>
              </label>
              <input
                type="text"
                placeholder="Nom du manager"
                value={form.intitule}
                onChange={handleChange('intitule')}
                required
              />
              {errors.intitule && (
                <span style={{ color: '#dc2626', fontSize: 12 }}>{errors.intitule}</span>
              )}
            </div>

            {/* Projet / organisation & Responsable */}
            <div className="mgr-form-row">
              <div className="mgr-form-group">
                <label>Projet / organisation</label>
                <select
                  value={form.projetId}
                  onChange={handleChange('projetId')}
                  disabled={loadingProjects}
                >
                  <option value="">Sélectionner un projet</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.nom}
                    </option>
                  ))}
                  {projects.length === 0 && (
                    <option value="" disabled>Aucun projet actif</option>
                  )}
                </select>
              </div>

              <div className="mgr-form-group">
                <label>Responsable</label>
                <select
                  value={form.responsable}
                  onChange={handleChange('responsable')}
                >
                  <option value={form.responsable}>{form.responsable}</option>
                  <option value="Direction Générale">Direction Générale</option>
                  <option value="Admin CBE">Admin CBE</option>
                </select>
              </div>
            </div>

            {/* Description */}
            <div className="mgr-form-group">
              <label>Description</label>
              <textarea
                placeholder="Ajoutez les informations utiles..."
                value={form.description}
                onChange={handleChange('description')}
                rows={3}
              />
            </div>

            {/* Date d'échéance & Priorité */}
            <div className="mgr-form-row">
              <div className="mgr-form-group">
                <label>Date d'échéance</label>
                <input
                  type="date"
                  value={form.dateEcheance}
                  onChange={handleChange('dateEcheance')}
                />
              </div>

              <div className="mgr-form-group">
                <label>Priorité</label>
                <select
                  value={form.priorite}
                  onChange={handleChange('priorite')}
                >
                  <option value="Basse">Basse</option>
                  <option value="Normale">Normale</option>
                  <option value="Haute">Haute</option>
                  <option value="Urgente">Urgente</option>
                </select>
              </div>
            </div>

            {/* Paramètres du compte de connexion (Email & Téléphone) */}
            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                onClick={() => setShowAdvancedAccount(!showAdvancedAccount)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#0a6ed1',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <span>{showAdvancedAccount ? '▲ Masquer' : '▼ Coordonnées & Accès utilisateur'}</span>
                <span style={{ color: '#94a3b8', fontWeight: 400 }}>
                  ({form.email || 'Email auto-généré si vide'})
                </span>
              </button>

              {showAdvancedAccount && (
                <div style={{ marginTop: 12, padding: 12, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="mgr-form-group">
                    <label>Email de connexion</label>
                    <input
                      type="email"
                      placeholder="Ex: sarah.amrani@cbe.ma (généré automatiquement si vide)"
                      value={form.email}
                      onChange={handleChange('email')}
                    />
                    {errors.email && (
                      <span style={{ color: '#dc2626', fontSize: 12 }}>{errors.email}</span>
                    )}
                  </div>

                  <div className="mgr-form-row">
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
                        <label>Mot de passe temporaire</label>
                        <input
                          type="text"
                          placeholder="Auto-généré si vide"
                          value={form.motDePasse}
                          onChange={handleChange('motDePasse')}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer avec Annuler & Créer */}
          <div className="mgr-modal-footer">
            <button
              type="button"
              className="mgr-btn-cancel"
              onClick={onClose}
              disabled={loading}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="mgr-btn-submit"
              disabled={loading}
            >
              {loading && <span className="mgr-spinner-ring" style={{ width: 14, height: 14, borderWidth: 2 }} />}
              {isEdit ? 'Enregistrer' : 'Créer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
