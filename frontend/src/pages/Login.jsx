// src/pages/Login.jsx
import { useState } from 'react';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import api from '../api/axios';

export default function Login({ onLogin, onHome, onRegister }) {
  const [email, setEmail] = useState('admin@cbe.ma');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/login', {
        email: email.trim(),
        motDePasse: password
      });

      const { token, user } = response.data;
      if (token) {
        localStorage.setItem('token', token);
      }
      if (user) {
        localStorage.setItem('user', JSON.stringify(user));
      }

      window.dispatchEvent(
        new CustomEvent('cbe-demo-action', {
          detail: `Bienvenue ${user?.prenom || ''} ${user?.nom || ''}`.trim()
        })
      );

      if (onLogin) {
        onLogin(response.data);
      }
    } catch (err) {
      console.error('Erreur lors de la connexion:', err);
      const msg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Impossible de se connecter. Vérifiez vos identifiants ou l'état du serveur.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    window.dispatchEvent(
      new CustomEvent('cbe-demo-action', {
        detail: "Lien de réinitialisation envoyé à votre adresse email."
      })
    );
  };

  const handleSupport = () => {
    window.dispatchEvent(
      new CustomEvent('cbe-demo-action', {
        detail: 'Support CBE contacté : support@cbe.ma'
      })
    );
  };

  return (
    <div className="login-page">
      {/* Left panel: Navy branding */}
      <div className="login-brand">
        <button type="button" className="auth-logo" onClick={onHome} title="Retour à l'accueil">
          <Logo inverted={true} height={38} />
        </button>

        <div>
          <span>COMPANY BUSINESS EXCHANGE</span>
          <h1>
            Les échanges projet,
            <br />
            enfin maîtrisés.
          </h1>
          <p>
            Centralisez les workflows, décisions et communications de votre entreprise dans un espace sécurisé.
          </p>
        </div>

        <small>© 2027 CBE · Confidentialité · Sécurité</small>
      </div>

      {/* Right panel: Login form */}
      <div className="login-panel">
        <form onSubmit={handleSubmit}>
          <button type="button" className="back-home" onClick={onHome}>
            ← Retour à l’accueil
          </button>

          <span className="mobile-logo">
            <Logo height={32} />
          </span>

          <p className="eyebrow">ESPACE SÉCURISÉ</p>
          <h2>Bienvenue</h2>
          <p>Connectez-vous à votre espace de travail.</p>

          {error && (
            <div className="auth-error" role="alert">
              <Icon name="shield" size={16} />
              <span>{error}</span>
            </div>
          )}

          <label>
            Adresse email
            <div>
              <Icon name="user" size={16} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@cbe.ma"
                required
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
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

          <div className="login-options">
            <label>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              Se souvenir de moi
            </label>
            <button type="button" onClick={handleForgotPassword}>
              Mot de passe oublié ?
            </button>
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Connexion en cours...' : 'Se connecter'}
          </button>

          <p className="auth-switch">
            Vous n’avez pas encore de compte ?{' '}
            <button type="button" onClick={onRegister}>
              Créer une entreprise
            </button>
          </p>

          <p className="login-help">
            Besoin d’aide ?{' '}
            <button type="button" onClick={handleSupport}>
              Contacter le support
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
