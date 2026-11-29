import { useState, useEffect, useMemo, useCallback } from 'react';
import api from '../api/axios';
import Icon from './Icon';
import { Button, Card, Badge, FormField, Skeleton } from './ui';
import './AccountProfilePage.css';

const DEFAULT_NOTIFICATION_PREFERENCES = {
  ETAPE_A_VALIDER: true,
  NOUVEAU_MESSAGE: true,
};

function formatProfileDate(dateStr) {
  if (!dateStr) return 'Jamais';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRoleDisplay(roleStr) {
  const r = (roleStr || '').toUpperCase();
  if (r.includes('ADMIN')) return { label: 'Administrateur', color: 'admin' };
  if (r.includes('MANAGER')) return { label: 'Manager', color: 'manager' };
  if (r.includes('PARTENAIRE')) return { label: 'Partenaire', color: 'partner' };
  if (r.includes('CLIENT')) return { label: 'Client', color: 'client' };
  return { label: roleStr || 'Utilisateur', color: 'default' };
}

export default function AccountProfilePage({
  user,
  onUserUpdated,
  interlocuteur,
  showNotifications = false,
  role: roleProp,
}) {
  const [activeTab, setActiveTab] = useState('personal'); // 'personal' | 'security' | 'preferences'
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: '' }

  // User loaded data
  const [profileInfo, setProfileInfo] = useState({});

  // Tab 1: Personal info form
  const [formData, setFormData] = useState({ prenom: '', nom: '', telephone: '' });
  const [initialFormData, setInitialFormData] = useState({ prenom: '', nom: '', telephone: '' });
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [personalErrors, setPersonalErrors] = useState({});

  // Tab 2: Security / Password form
  const [passwordData, setPasswordData] = useState({
    motDePasseActuel: '',
    nouveauMotDePasse: '',
    confirmation: '',
  });
  const [passwordVisibility, setPasswordVisibility] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [savingPassword, setSavingPassword] = useState(false);

  // Tab 3: Notification preferences
  const [notificationPreferences, setNotificationPreferences] = useState(DEFAULT_NOTIFICATION_PREFERENCES);
  const [initialNotificationPreferences, setInitialNotificationPreferences] = useState(DEFAULT_NOTIFICATION_PREFERENCES);
  const [savingPreferences, setSavingPreferences] = useState(false);

  // Load user profile from /auth/me
  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError('');
    try {
      const response = await api.get('/auth/me');
      const data = response.data || {};
      setProfileInfo(data);
      const initialContact = {
        prenom: data.prenom || '',
        nom: data.nom || '',
        telephone: data.telephone || '',
      };
      setFormData(initialContact);
      setInitialFormData(initialContact);

      const prefs = {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...(data.preferencesNotifications || {}),
      };
      setNotificationPreferences(prefs);
      setInitialNotificationPreferences(prefs);
    } catch (err) {
      setProfileError(err.response?.data?.error || 'Impossible de charger vos informations de profil.');
      setProfileInfo(user || {});
      const fallback = {
        prenom: user?.prenom || '',
        nom: user?.nom || '',
        telephone: user?.telephone || '',
      };
      setFormData(fallback);
      setInitialFormData(fallback);
    } finally {
      setProfileLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Determine role & badges
  const roleCode = roleProp || profileInfo.role || profileInfo.profil || user?.role || user?.profil || 'CLIENT';
  const roleDisplay = useMemo(() => getRoleDisplay(roleCode), [roleCode]);
  const isClientRole = roleCode.toUpperCase().includes('CLIENT');
  const isPartnerRole = roleCode.toUpperCase().includes('PARTENAIRE');
  const canShowNotifications = showNotifications || isClientRole;

  const initials = useMemo(() => {
    const p = formData.prenom || profileInfo.prenom || user?.prenom || '';
    const n = formData.nom || profileInfo.nom || user?.nom || '';
    return `${p[0] || ''}${n[0] || ''}`.toUpperCase() || 'U';
  }, [formData.prenom, formData.nom, profileInfo, user]);

  const fullName = useMemo(() => {
    const p = formData.prenom || profileInfo.prenom || user?.prenom || '';
    const n = formData.nom || profileInfo.nom || user?.nom || '';
    return `${p} ${n}`.trim() || 'Utilisateur';
  }, [formData.prenom, formData.nom, profileInfo, user]);

  const companyName = useMemo(() => {
    return (
      profileInfo.raisonSociale ||
      profileInfo.nomEntreprise ||
      user?.raisonSociale ||
      user?.nomEntreprise ||
      (roleCode.toUpperCase().includes('ADMIN') || roleCode.toUpperCase().includes('MANAGER')
        ? 'Cabinet CBE'
        : 'Entreprise non renseignée')
    );
  }, [profileInfo, user, roleCode]);

  // Form personal dirty check & validation
  const personalHasChanges = useMemo(() => {
    return (
      formData.prenom !== initialFormData.prenom ||
      formData.nom !== initialFormData.nom ||
      formData.telephone !== initialFormData.telephone
    );
  }, [formData, initialFormData]);

  const personalValid = useMemo(() => {
    const prenomOk = formData.prenom.trim().length >= 2 && formData.prenom.trim().length <= 50;
    const nomOk = formData.nom.trim().length >= 2 && formData.nom.trim().length <= 50;
    const phoneTrim = formData.telephone.trim();
    const phoneOk = !phoneTrim || /^\+[1-9]\d{7,14}$/.test(phoneTrim);
    return prenomOk && nomOk && phoneOk;
  }, [formData]);

  // Password criteria computation
  const passwordCriteria = useMemo(() => {
    const p = passwordData.nouveauMotDePasse || '';
    const current = passwordData.motDePasseActuel || '';
    return {
      length: p.length >= 8,
      uppercase: /[A-Z]/.test(p),
      lowercase: /[a-z]/.test(p),
      number: /[0-9]/.test(p),
      different: Boolean(p && current && p !== current),
    };
  }, [passwordData.nouveauMotDePasse, passwordData.motDePasseActuel]);

  const passwordStrength = useMemo(() => {
    let score = 0;
    if (passwordCriteria.length) score += 1;
    if (passwordCriteria.uppercase) score += 1;
    if (passwordCriteria.lowercase) score += 1;
    if (passwordCriteria.number) score += 1;
    if (passwordCriteria.different) score += 1;
    return score;
  }, [passwordCriteria]);

  const passwordValid = useMemo(() => {
    return (
      Boolean(passwordData.motDePasseActuel) &&
      Object.values(passwordCriteria).every(Boolean) &&
      passwordData.confirmation === passwordData.nouveauMotDePasse
    );
  }, [passwordData, passwordCriteria]);

  // Handle personal info submit
  const handleSavePersonal = async (e) => {
    e.preventDefault();
    setFeedback(null);
    const errors = {};
    if (formData.prenom.trim().length < 2) errors.prenom = 'Le prénom doit comporter au moins 2 caractères.';
    if (formData.nom.trim().length < 2) errors.nom = 'Le nom doit comporter au moins 2 caractères.';
    const phone = formData.telephone.trim();
    if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) {
      errors.telephone = 'Le numéro doit être au format international (ex: +33123456789 ou +212612345678).';
    }
    setPersonalErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      setSavingPersonal(true);
      const response = await api.patch('/auth/me', {
        prenom: formData.prenom.trim(),
        nom: formData.nom.trim(),
        telephone: phone || null,
      });
      const updated = response.data || {};
      setProfileInfo((prev) => ({ ...prev, ...updated }));
      setInitialFormData({
        prenom: updated.prenom || formData.prenom,
        nom: updated.nom || formData.nom,
        telephone: updated.telephone || '',
      });
      if (onUserUpdated) {
        onUserUpdated({ ...user, ...updated });
      }
      setFeedback({ type: 'success', message: 'Vos informations personnelles ont été mises à jour.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error || 'Impossible de mettre à jour le profil.',
      });
    } finally {
      setSavingPersonal(false);
    }
  };

  // Handle password submit
  const handleSavePassword = async (e) => {
    e.preventDefault();
    setFeedback(null);
    const errors = {};
    if (!passwordData.motDePasseActuel) {
      errors.current = 'Veuillez saisir votre mot de passe actuel.';
    }
    if (!Object.values(passwordCriteria).every(Boolean)) {
      errors.next = 'Le nouveau mot de passe ne respecte pas tous les critères de sécurité.';
    }
    if (passwordData.confirmation !== passwordData.nouveauMotDePasse) {
      errors.confirm = 'La confirmation doit correspondre exactement au nouveau mot de passe.';
    }
    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      setSavingPassword(true);
      const res = await api.post('/auth/me/password', {
        motDePasseActuel: passwordData.motDePasseActuel,
        nouveauMotDePasse: passwordData.nouveauMotDePasse,
      });
      if (res.data?.token) {
        localStorage.setItem('token', res.data.token);
      }
      setPasswordData({ motDePasseActuel: '', nouveauMotDePasse: '', confirmation: '' });
      setPasswordErrors({});
      setProfileInfo((prev) => ({ ...prev, passwordChangedAt: new Date().toISOString() }));
      setFeedback({ type: 'success', message: 'Votre mot de passe a été mis à jour avec succès.' });
    } catch (err) {
      const msg = err.response?.data?.error || 'Erreur lors du changement de mot de passe.';
      setFeedback({ type: 'error', message: msg });
      if (msg.toLowerCase().includes('actuel')) {
        setPasswordErrors((prev) => ({ ...prev, current: msg }));
      }
    } finally {
      setSavingPassword(false);
    }
  };

  // Handle notification preferences submit
  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setFeedback(null);
    try {
      setSavingPreferences(true);
      const res = await api.patch('/auth/me', {
        preferencesNotifications: notificationPreferences,
      });
      const updated = res.data || {};
      setProfileInfo((prev) => ({ ...prev, ...updated }));
      setInitialNotificationPreferences(notificationPreferences);
      setFeedback({ type: 'success', message: 'Vos préférences de notification ont été enregistrées.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error || 'Impossible d’enregistrer les préférences.',
      });
    } finally {
      setSavingPreferences(false);
    }
  };

  const preferencesHasChanges = useMemo(() => {
    return (
      notificationPreferences.ETAPE_A_VALIDER !== initialNotificationPreferences.ETAPE_A_VALIDER ||
      notificationPreferences.NOUVEAU_MESSAGE !== initialNotificationPreferences.NOUVEAU_MESSAGE
    );
  }, [notificationPreferences, initialNotificationPreferences]);

  return (
    <div className="account-profile-page">
      {/* ── Page Header ── */}
      <header className="account-profile-header">
        <div>
          <span className="account-profile-tag">COMPTE</span>
          <h1 className="account-profile-title">Mon profil</h1>
          <p className="account-profile-subtitle">
            Gérez vos informations personnelles, votre sécurité et vos préférences.
          </p>
        </div>
      </header>

      {/* ── Feedback Banner ── */}
      {feedback && (
        <div className={`account-profile-feedback is-${feedback.type}`} role="status">
          <Icon name={feedback.type === 'success' ? 'checkCircle' : 'alertCircle'} size={18} />
          <span>{feedback.message}</span>
          <button
            type="button"
            className="account-profile-feedback-close"
            onClick={() => setFeedback(null)}
            aria-label="Fermer"
          >
            ×
          </button>
        </div>
      )}

      {profileError && (
        <div className="account-profile-feedback is-error" role="alert">
          <Icon name="alertCircle" size={18} />
          <span>{profileError}</span>
          <Button variant="secondary" size="sm" onClick={loadProfile}>
            Réessayer
          </Button>
        </div>
      )}

      {/* ── Navigation Tabs ── */}
      <nav className="account-profile-tabs" aria-label="Sections du profil">
        <button
          type="button"
          className={`account-profile-tab ${activeTab === 'personal' ? 'is-active' : ''}`}
          onClick={() => { setActiveTab('personal'); setFeedback(null); }}
        >
          <Icon name="user" size={16} />
          <span>Informations personnelles</span>
        </button>
        <button
          type="button"
          className={`account-profile-tab ${activeTab === 'security' ? 'is-active' : ''}`}
          onClick={() => { setActiveTab('security'); setFeedback(null); }}
        >
          <Icon name="shield" size={16} />
          <span>Sécurité & mot de passe</span>
        </button>
        {canShowNotifications && (
          <button
            type="button"
            className={`account-profile-tab ${activeTab === 'preferences' ? 'is-active' : ''}`}
            onClick={() => { setActiveTab('preferences'); setFeedback(null); }}
          >
            <Icon name="bell" size={16} />
            <span>Préférences</span>
          </button>
        )}
      </nav>

      {profileLoading ? (
        <div className="account-profile-loading">
          <Skeleton count={4} card />
          <span>Chargement de votre profil…</span>
        </div>
      ) : (
        <div className="account-profile-tab-content">
          {/* =========================================================
              TAB 1: INFORMATIONS PERSONNELLES
             ========================================================= */}
          {activeTab === 'personal' && (
            <div className="account-profile-grid">
              {/* Left Column: Summary & Contact Cards */}
              <aside className="account-profile-aside">
                {/* Identity Summary Card */}
                <Card className="account-profile-card account-profile-identity-card">
                  <div className="account-profile-avatar-wrap">
                    <div className="account-profile-avatar">{initials}</div>
                  </div>
                  <h2 className="account-profile-user-name">{fullName}</h2>
                  <div className="account-profile-role-wrap">
                    <span className={`account-profile-role-pill is-${roleDisplay.color}`}>
                      {roleDisplay.label}
                    </span>
                  </div>
                  <p className="account-profile-company">{companyName}</p>
                </Card>

                {/* Interlocuteur Card (if applicable) */}
                {interlocuteur ? (
                  <Card className="account-profile-card">
                    <div className="account-profile-panel-head">
                      <Icon name="users" size={17} />
                      <h3>Votre interlocuteur</h3>
                    </div>
                    <div className="account-profile-interlocuteur-body">
                      <strong>{interlocuteur.nom || 'Responsable de projet'}</strong>
                      {interlocuteur.email && <span>{interlocuteur.email}</span>}
                      {interlocuteur.projet && <small>Projet : {interlocuteur.projet}</small>}
                    </div>
                  </Card>
                ) : (isClientRole || isPartnerRole) ? (
                  <Card className="account-profile-card">
                    <div className="account-profile-panel-head">
                      <Icon name="users" size={17} />
                      <h3>Votre interlocuteur</h3>
                    </div>
                    <p className="account-profile-muted">
                      Votre interlocuteur sera assigné dès qu’un projet sera actif.
                    </p>
                  </Card>
                ) : null}

                {/* Account Activity Card */}
                <Card className="account-profile-card">
                  <div className="account-profile-panel-head">
                    <Icon name="clock" size={17} />
                    <h3>Activité du compte</h3>
                  </div>
                  <div className="account-profile-activity-item">
                    <span>Dernière connexion</span>
                    <strong>{formatProfileDate(profileInfo.derniereConnexion)}</strong>
                  </div>
                </Card>
              </aside>

              {/* Right Column: Editable Contact Form */}
              <main className="account-profile-main">
                <Card className="account-profile-card">
                  <form onSubmit={handleSavePersonal} noValidate>
                    <div className="account-profile-section-heading">
                      <div>
                        <h2>Coordonnées professionnelles</h2>
                        <p>Les champs de contact peuvent être mis à jour à tout moment.</p>
                      </div>
                    </div>

                    <div className="account-profile-form-grid">
                      <FormField
                        label="Prénom *"
                        htmlFor="profile-first-name"
                        error={personalErrors.prenom}
                      >
                        <input
                          id="profile-first-name"
                          className="account-profile-input"
                          type="text"
                          autoComplete="given-name"
                          minLength={2}
                          maxLength={50}
                          value={formData.prenom}
                          onChange={(e) => setFormData((prev) => ({ ...prev, prenom: e.target.value }))}
                          aria-invalid={Boolean(personalErrors.prenom)}
                        />
                      </FormField>

                      <FormField
                        label="Nom *"
                        htmlFor="profile-last-name"
                        error={personalErrors.nom}
                      >
                        <input
                          id="profile-last-name"
                          className="account-profile-input"
                          type="text"
                          autoComplete="family-name"
                          minLength={2}
                          maxLength={50}
                          value={formData.nom}
                          onChange={(e) => setFormData((prev) => ({ ...prev, nom: e.target.value }))}
                          aria-invalid={Boolean(personalErrors.nom)}
                        />
                      </FormField>

                      <FormField
                        label="Téléphone"
                        htmlFor="profile-phone"
                        error={personalErrors.telephone}
                        help="Format international, par exemple +33123456789 ou +212612345678."
                      >
                        <input
                          id="profile-phone"
                          className="account-profile-input"
                          type="tel"
                          autoComplete="tel"
                          placeholder="+212612345678"
                          value={formData.telephone}
                          onChange={(e) => setFormData((prev) => ({ ...prev, telephone: e.target.value }))}
                          aria-invalid={Boolean(personalErrors.telephone)}
                        />
                      </FormField>

                      <FormField
                        label="Adresse e-mail"
                        htmlFor="profile-email"
                        help="Pour modifier votre email, contactez l'administrateur."
                      >
                        <div className="account-profile-locked-field">
                          <Icon name="lock" size={15} />
                          <input
                            id="profile-email"
                            className="account-profile-input"
                            type="email"
                            value={profileInfo.email || user?.email || '—'}
                            readOnly
                            disabled
                          />
                        </div>
                      </FormField>

                      <FormField
                        label="Entreprise"
                        htmlFor="profile-company"
                      >
                        <div className="account-profile-locked-field">
                          <Icon name="lock" size={15} />
                          <input
                            id="profile-company"
                            className="account-profile-input"
                            value={companyName}
                            readOnly
                            disabled
                          />
                        </div>
                      </FormField>

                      <FormField
                        label="Adresse de l’entreprise"
                        htmlFor="profile-address"
                      >
                        <div className="account-profile-locked-field">
                          <Icon name="home" size={15} />
                          <input
                            id="profile-address"
                            className="account-profile-input"
                            value={profileInfo.adresseEntreprise || user?.adresseEntreprise || 'Siège social non renseigné'}
                            readOnly
                            disabled
                          />
                        </div>
                      </FormField>

                      <FormField
                        label="Rôle"
                        htmlFor="profile-role"
                      >
                        <div className="account-profile-locked-field">
                          <Icon name="lock" size={15} />
                          <input
                            id="profile-role"
                            className="account-profile-input"
                            value={roleDisplay.label}
                            readOnly
                            disabled
                          />
                        </div>
                      </FormField>
                    </div>

                    <div className="account-profile-form-footer">
                      <Button
                        type="submit"
                        disabled={!personalHasChanges || !personalValid || savingPersonal}
                        loading={savingPersonal}
                      >
                        {savingPersonal ? 'Enregistrement…' : 'Enregistrer les modifications'}
                      </Button>
                    </div>
                  </form>
                </Card>
              </main>
            </div>
          )}

          {/* =========================================================
              TAB 2: SÉCURITÉ & MOT DE PASSE
             ========================================================= */}
          {activeTab === 'security' && (
            <div className="account-profile-grid">
              {/* Left Column: Security Overview Card */}
              <aside className="account-profile-aside">
                <Card className="account-profile-card">
                  <div className="account-profile-panel-head">
                    <Icon name="shield" size={17} />
                    <h3>Sécurité du compte</h3>
                  </div>
                  <div className="account-profile-security-badge-card">
                    <span className="account-profile-status-pill is-secure">
                      <Icon name="checkCircle" size={14} />
                      Compte protégé
                    </span>
                    <p className="account-profile-muted">
                      Votre session est authentifiée par jeton sécurisé JWT.
                    </p>
                  </div>
                  <div className="account-profile-activity-item" style={{ marginTop: '16px' }}>
                    <span>Dernier changement</span>
                    <strong>{formatProfileDate(profileInfo.passwordChangedAt)}</strong>
                  </div>
                </Card>

                <Card className="account-profile-card">
                  <div className="account-profile-panel-head">
                    <Icon name="lock" size={17} />
                    <h3>Bonnes pratiques</h3>
                  </div>
                  <ul className="account-profile-tips-list">
                    <li>Utilisez un mot de passe unique pour votre compte CBE.</li>
                    <li>Ne partagez jamais vos identifiants professionnels.</li>
                    <li>Assurez-vous de valider les 5 critères de robustesse.</li>
                  </ul>
                </Card>
              </aside>

              {/* Right Column: Change Password Form */}
              <main className="account-profile-main">
                <Card className="account-profile-card">
                  <form onSubmit={handleSavePassword} noValidate>
                    <div className="account-profile-section-heading">
                      <div>
                        <h2>Changer le mot de passe</h2>
                        <p>Choisissez un mot de passe distinct de celui utilisé actuellement.</p>
                      </div>
                    </div>

                    <FormField
                      label="Mot de passe actuel *"
                      htmlFor="current-password"
                      error={passwordErrors.current}
                    >
                      <div className="account-profile-password-wrap">
                        <input
                          id="current-password"
                          className="account-profile-input"
                          type={passwordVisibility.current ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={passwordData.motDePasseActuel}
                          onChange={(e) => {
                            setPasswordData((prev) => ({ ...prev, motDePasseActuel: e.target.value }));
                            setPasswordErrors((prev) => ({ ...prev, current: '' }));
                          }}
                          aria-invalid={Boolean(passwordErrors.current)}
                        />
                        <button
                          type="button"
                          className="account-profile-eye-btn"
                          aria-label={passwordVisibility.current ? 'Masquer' : 'Afficher'}
                          onClick={() => setPasswordVisibility((prev) => ({ ...prev, current: !prev.current }))}
                        >
                          <Icon name={passwordVisibility.current ? 'eyeOff' : 'eye'} size={17} />
                        </button>
                      </div>
                    </FormField>

                    <FormField
                      label="Nouveau mot de passe *"
                      htmlFor="new-password"
                      error={passwordErrors.next}
                    >
                      <div className="account-profile-password-wrap">
                        <input
                          id="new-password"
                          className="account-profile-input"
                          type={passwordVisibility.next ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={passwordData.nouveauMotDePasse}
                          onChange={(e) => {
                            setPasswordData((prev) => ({ ...prev, nouveauMotDePasse: e.target.value }));
                            setPasswordErrors((prev) => ({ ...prev, next: '' }));
                          }}
                          aria-invalid={Boolean(passwordErrors.next)}
                        />
                        <button
                          type="button"
                          className="account-profile-eye-btn"
                          aria-label={passwordVisibility.next ? 'Masquer' : 'Afficher'}
                          onClick={() => setPasswordVisibility((prev) => ({ ...prev, next: !prev.next }))}
                        >
                          <Icon name={passwordVisibility.next ? 'eyeOff' : 'eye'} size={17} />
                        </button>
                      </div>
                    </FormField>

                    {/* Strength Gauge Bar */}
                    <div className="account-profile-strength-bar">
                      <div className="account-profile-strength-meters">
                        {[0, 1, 2, 3, 4].map((idx) => (
                          <span
                            key={idx}
                            className={`account-profile-meter-segment ${
                              idx < passwordStrength ? `is-active strength-${passwordStrength}` : ''
                            }`}
                          />
                        ))}
                      </div>
                      <span className="account-profile-strength-label">
                        {passwordStrength < 2
                          ? 'Faible'
                          : passwordStrength < 4
                          ? 'Moyen'
                          : passwordStrength === 4
                          ? 'Bon'
                          : 'Fort'}
                      </span>
                    </div>

                    {/* Criteria Checklist */}
                    <ul className="account-profile-criteria-list" aria-label="Critères requis pour le mot de passe">
                      <li className={passwordCriteria.length ? 'is-valid' : ''}>
                        <span className="criteria-check">{passwordCriteria.length ? '✓' : '○'}</span>
                        8 caractères minimum
                      </li>
                      <li className={passwordCriteria.uppercase ? 'is-valid' : ''}>
                        <span className="criteria-check">{passwordCriteria.uppercase ? '✓' : '○'}</span>
                        Une lettre majuscule
                      </li>
                      <li className={passwordCriteria.lowercase ? 'is-valid' : ''}>
                        <span className="criteria-check">{passwordCriteria.lowercase ? '✓' : '○'}</span>
                        Une lettre minuscule
                      </li>
                      <li className={passwordCriteria.number ? 'is-valid' : ''}>
                        <span className="criteria-check">{passwordCriteria.number ? '✓' : '○'}</span>
                        Un chiffre
                      </li>
                      <li className={passwordCriteria.different ? 'is-valid' : ''}>
                        <span className="criteria-check">{passwordCriteria.different ? '✓' : '○'}</span>
                        Différent de l’ancien mot de passe
                      </li>
                    </ul>

                    <FormField
                      label="Confirmer le nouveau mot de passe *"
                      htmlFor="confirm-password"
                      error={
                        passwordErrors.confirm ||
                        (passwordData.confirmation && passwordData.confirmation !== passwordData.nouveauMotDePasse
                          ? 'La confirmation ne correspond pas au nouveau mot de passe.'
                          : '')
                      }
                    >
                      <div className="account-profile-password-wrap">
                        <input
                          id="confirm-password"
                          className="account-profile-input"
                          type={passwordVisibility.confirm ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={passwordData.confirmation}
                          onChange={(e) => {
                            setPasswordData((prev) => ({ ...prev, confirmation: e.target.value }));
                            setPasswordErrors((prev) => ({ ...prev, confirm: '' }));
                          }}
                          aria-invalid={Boolean(
                            passwordErrors.confirm ||
                              (passwordData.confirmation &&
                                passwordData.confirmation !== passwordData.nouveauMotDePasse)
                          )}
                        />
                        <button
                          type="button"
                          className="account-profile-eye-btn"
                          aria-label={passwordVisibility.confirm ? 'Masquer' : 'Afficher'}
                          onClick={() => setPasswordVisibility((prev) => ({ ...prev, confirm: !prev.confirm }))}
                        >
                          <Icon name={passwordVisibility.confirm ? 'eyeOff' : 'eye'} size={17} />
                        </button>
                      </div>
                    </FormField>

                    <div className="account-profile-form-footer">
                      <Button
                        type="submit"
                        disabled={!passwordValid || savingPassword}
                        loading={savingPassword}
                      >
                        {savingPassword ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
                      </Button>
                    </div>
                  </form>
                </Card>
              </main>
            </div>
          )}

          {/* =========================================================
              TAB 3: PRÉFÉRENCES (NOTIFICATIONS)
             ========================================================= */}
          {activeTab === 'preferences' && canShowNotifications && (
            <div className="account-profile-grid">
              {/* Left Column: Info */}
              <aside className="account-profile-aside">
                <Card className="account-profile-card">
                  <div className="account-profile-panel-head">
                    <Icon name="bell" size={17} />
                    <h3>Alertes & Événements</h3>
                  </div>
                  <p className="account-profile-muted">
                    Choisissez les actions pour lesquelles vous souhaitez recevoir un indicateur de notification dans l’application.
                  </p>
                </Card>
              </aside>

              {/* Right Column: Preferences Form */}
              <main className="account-profile-main">
                <Card className="account-profile-card">
                  <form onSubmit={handleSavePreferences}>
                    <div className="account-profile-section-heading">
                      <div>
                        <h2>Préférences de notification</h2>
                        <p>Définissez les alertes prioritaires pour vos projets.</p>
                      </div>
                    </div>

                    <div className="account-profile-prefs-group">
                      <label className="account-profile-pref-row">
                        <div className="account-profile-pref-info">
                          <strong>Étape à valider</strong>
                          <span>Recevez une alerte lorsqu’une étape de workflow ou un livrable attend votre approbation.</span>
                        </div>
                        <input
                          type="checkbox"
                          className="account-profile-checkbox"
                          checked={Boolean(notificationPreferences.ETAPE_A_VALIDER)}
                          onChange={(e) =>
                            setNotificationPreferences((prev) => ({
                              ...prev,
                              ETAPE_A_VALIDER: e.target.checked,
                            }))
                          }
                        />
                      </label>

                      <label className="account-profile-pref-row">
                        <div className="account-profile-pref-info">
                          <strong>Nouveau message</strong>
                          <span>Soyez notifié dès qu’un message est publié dans la discussion de votre projet.</span>
                        </div>
                        <input
                          type="checkbox"
                          className="account-profile-checkbox"
                          checked={Boolean(notificationPreferences.NOUVEAU_MESSAGE)}
                          onChange={(e) =>
                            setNotificationPreferences((prev) => ({
                              ...prev,
                              NOUVEAU_MESSAGE: e.target.checked,
                            }))
                          }
                        />
                      </label>
                    </div>

                    <div className="account-profile-form-footer">
                      <Button
                        type="submit"
                        disabled={!preferencesHasChanges || savingPreferences}
                        loading={savingPreferences}
                      >
                        {savingPreferences ? 'Enregistrement…' : 'Enregistrer les préférences'}
                      </Button>
                    </div>
                  </form>
                </Card>
              </main>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
