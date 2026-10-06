// src/pages/Register.jsx
import { useState } from 'react';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import api from '../api/axios';

const STEPS = [
  { title: 'Entreprise', desc: 'Informations de votre organisation' },
  { title: 'Administrateur', desc: 'Création du compte principal' },
  { title: 'Confirmation', desc: 'Votre espace est prêt' }
];

export default function Register({ onComplete, onLogin, onHome }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    nomEntreprise: '',
    secteur: '',
    taille: '1-10',
    pays: 'MA',
    prenom: '',
    nom: '',
    email: '',
    password: '',
    termsAccepted: false
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleNextStep1 = (e) => {
    e.preventDefault();
    if (!formData.nomEntreprise.trim()) {
      setError("Veuillez renseigner le nom de l'entreprise.");
      return;
    }
    setError('');
    setStep(2);
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!formData.termsAccepted) {
      setError('Veuillez accepter les conditions générales pour continuer.');
      return;
    }
    if (formData.password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const payload = {
        nomEntreprise: formData.nomEntreprise.trim(),
        secteur: formData.secteur || 'Services & conseil',
        taille: formData.taille,
        pays: formData.pays,
        prenom: formData.prenom.trim(),
        nom: formData.nom.trim(),
        email: formData.email.trim(),
        motDePasse: formData.password
      };

      const response = await api.post('/auth/register', payload);

      const { token, user } = response.data;
      if (token) {
        localStorage.setItem('token', token);
      }
      if (user) {
        localStorage.setItem('user', JSON.stringify(user));
      }

      window.dispatchEvent(
        new CustomEvent('cbe-demo-action', {
          detail: `Espace créé pour ${formData.nomEntreprise}`
        })
      );

      setStep(3);
    } catch (err) {
      console.error("Erreur lors de l'inscription:", err);
      const msg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Une erreur est survenue lors de la création de l'espace.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page">
      {/* Left panel: Steps & branding */}
      <aside>
        <button type="button" className="auth-logo" onClick={onHome} title="Retour à l'accueil">
          <Logo inverted={true} height={38} />
        </button>

        <div>
          <p>CRÉATION DE VOTRE ESPACE</p>
          <h1>
            Quelques informations
            <br />
            pour commencer.
          </h1>

          <div className="register-steps">
            {STEPS.map((s, i) => {
              const stepNum = i + 1;
              const isDone = step > stepNum;
              const isActive = step === stepNum;
              const className = isActive ? 'active' : isDone ? 'done' : '';

              return (
                <div className={className} key={s.title}>
                  <i>{isDone ? '✓' : stepNum}</i>
                  <span>
                    <strong>{s.title}</strong>
                    <small>{s.desc}</small>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <small>Vos données sont protégées et ne seront jamais partagées.</small>
      </aside>

      {/* Right panel: Main step forms */}
      <main>
        <button type="button" className="back-home" onClick={onHome}>
          ← Retour à l’accueil
        </button>

        {step === 1 && (
          <form onSubmit={handleNextStep1}>
            <p className="eyebrow">ÉTAPE 1 SUR 3</p>
            <h2>Parlez-nous de votre entreprise</h2>
            <p>Ces informations permettront de personnaliser votre espace CBE.</p>

            {error && (
              <div className="auth-error" role="alert">
                <Icon name="shield" size={16} />
                <span>{error}</span>
              </div>
            )}

            <label>
              Nom de l’entreprise
              <div>
                <Icon name="building" size={16} />
                <input
                  required
                  name="nomEntreprise"
                  value={formData.nomEntreprise}
                  onChange={handleChange}
                  placeholder="Ex. Atlas Consulting"
                />
              </div>
            </label>

            <div className="form-grid">
              <label>
                Secteur d’activité
                <select
                  name="secteur"
                  value={formData.secteur}
                  onChange={handleChange}
                  required
                >
                  <option value="">Sélectionner</option>
                  <option value="Services & conseil">Services & conseil</option>
                  <option value="Informatique & Télécoms">Informatique & Télécoms</option>
                  <option value="BTP & Construction">BTP & Construction</option>
                  <option value="Industrie & Logistique">Industrie & Logistique</option>
                  <option value="Finance & Assurance">Finance & Assurance</option>
                  <option value="Autre">Autre</option>
                </select>
              </label>

              <label>
                Taille de l’entreprise
                <select
                  name="taille"
                  value={formData.taille}
                  onChange={handleChange}
                  required
                >
                  <option value="1-10">1 – 10 employés</option>
                  <option value="11-50">11 – 50 employés</option>
                  <option value="51-200">51 – 200 employés</option>
                  <option value="201-500">201 – 500 employés</option>
                  <option value="500+">500+ employés</option>
                </select>
              </label>
            </div>

            <label>
              Pays
              <select
                name="pays"
                value={formData.pays}
                onChange={handleChange}
                required
              >
                <option value="MA">Maroc</option>
                <option value="FR">France</option>
                <option value="BE">Belgique</option>
                <option value="Autre">Autre</option>
              </select>
            </label>

            <button type="submit" className="btn btn-primary">
              Continuer &gt;
            </button>

            <p className="auth-switch">
              Vous avez déjà un compte ?{' '}
              <button type="button" onClick={onLogin}>
                Se connecter
              </button>
            </p>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleRegisterSubmit}>
            <p className="eyebrow">ÉTAPE 2 SUR 3</p>
            <h2>Créez votre compte administrateur</h2>
            <p>Ce compte disposera de la vue globale et pourra inviter les autres utilisateurs.</p>

            {error && (
              <div className="auth-error" role="alert">
                <Icon name="shield" size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-grid">
              <label>
                Prénom
                <input
                  required
                  name="prenom"
                  value={formData.prenom}
                  onChange={handleChange}
                  placeholder="Votre prénom"
                  autoComplete="given-name"
                />
              </label>
              <label>
                Nom
                <input
                  required
                  name="nom"
                  value={formData.nom}
                  onChange={handleChange}
                  placeholder="Votre nom"
                  autoComplete="family-name"
                />
              </label>
            </div>

            <label>
              Adresse email professionnelle
              <div>
                <Icon name="user" size={16} />
                <input
                  type="email"
                  required
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="nom@entreprise.com"
                  autoComplete="email"
                />
              </div>
            </label>

            <label>
              Mot de passe
              <div>
                <Icon name="lock" size={16} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="8 caractères minimum"
                  autoComplete="new-password"
                  minLength={6}
                />
                <button
                  type="button"
                  className="icon-btn-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  title={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  <Icon name="eye" size={16} />
                </button>
              </div>
            </label>

            <label className="terms">
              <input
                type="checkbox"
                required
                name="termsAccepted"
                checked={formData.termsAccepted}
                onChange={handleChange}
              />
              J’accepte les conditions générales et la politique de confidentialité.
            </label>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Création de votre espace...' : 'Créer mon espace >'}
            </button>

            <p className="auth-switch">
              Vous avez déjà un compte ?{' '}
              <button type="button" onClick={onLogin}>
                Se connecter
              </button>
            </p>
          </form>
        )}

        {step === 3 && (
          <div className="register-success">
            <span>
              <Icon name="check" size={36} />
            </span>
            <p className="eyebrow">INSCRIPTION TERMINÉE</p>
            <h2>Votre espace est prêt.</h2>
            <p>
              Bienvenue sur CBE. Votre entreprise <strong>{formData.nomEntreprise}</strong> et votre compte
              administrateur ont été configurés avec succès. Vous pouvez maintenant accéder à votre tableau de bord.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onComplete || onLogin}
            >
              Accéder à mon espace
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
