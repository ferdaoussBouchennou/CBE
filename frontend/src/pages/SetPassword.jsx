import { useEffect, useMemo, useState } from 'react';
import api from '../api/axios';
import Logo from '../components/Logo';
import Icon from '../components/Icon';

export default function SetPassword({ onLogin, onHome }) {
  const token = useMemo(() => new URLSearchParams(window.location.search).get('token') || '', []);
  const [info, setInfo] = useState(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/auth/invitation', { params: { token } })
      .then(({ data }) => setInfo(data))
      .catch(() => setInfo({ valid: false }))
      .finally(() => setLoading(false));
  }, [token]);

  const rules = [
    ['8 caractères minimum', password.length >= 8],
    ['Une lettre majuscule', /[A-Z]/.test(password)],
    ['Une lettre minuscule', /[a-z]/.test(password)],
    ['Un chiffre', /\d/.test(password)],
  ];
  const strength = rules.filter(([, valid]) => valid).length;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (strength !== 4) return setError('Le mot de passe ne respecte pas encore toutes les règles.');
    if (password !== confirmation) return setError('La confirmation du mot de passe ne correspond pas.');
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/set-password', { token, nouveauMotDePasse: password, confirmationMotDePasse: confirmation });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onLogin?.(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de définir le mot de passe.');
    } finally { setSubmitting(false); }
  };

  return <div className="login-page"><div className="login-brand"><button type="button" className="auth-logo" onClick={onHome}><Logo inverted height={56} /></button><div><span>COMPANY BUSINESS EXCHANGE</span><h1>Bienvenue dans<br />votre espace CBE.</h1></div><small>© CBE · Confidentialité · Sécurité</small></div>
    <div className="login-panel"><form onSubmit={submit}><button type="button" className="back-home" onClick={onHome}>← Retour à l’accueil</button><span className="mobile-logo"><Logo height={44} /></span><p className="eyebrow">ACTIVATION DU COMPTE</p><h2>Définir votre mot de passe</h2>
      {loading ? <p>Vérification du lien…</p> : !info?.valid ? <div className="auth-error" role="alert"><Icon name="shield" size={16} /><span>Ce lien est invalide, expiré ou déjà utilisé. Contactez l’entreprise pour demander un nouveau lien.</span></div> : <>
        <p>{info.type === 'INVITATION' ? `${info.companyName} vous invite en tant que ${info.role}.` : 'Choisissez un nouveau mot de passe pour votre compte.'}</p>
        <label>Adresse email<div><Icon name="user" size={16} /><input type="email" value={info.email} readOnly /></div></label>
        {error && <div className="auth-error" role="alert"><Icon name="shield" size={16} /><span>{error}</span></div>}
        <label>Nouveau mot de passe<div><Icon name="lock" size={16} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required /><button type="button" className="icon-btn-toggle" onClick={() => setShowPassword(!showPassword)} aria-label="Afficher/masquer le mot de passe"><Icon name="eye" size={16} /></button></div></label>
        <div className="password-rules">{rules.map(([label, valid]) => <span key={label} className={valid ? 'valid' : ''}>{valid ? '✓' : '○'} {label}</span>)}<div className="password-strength" aria-label={`Robustesse ${strength} sur 4`}>{rules.map(([, valid], index) => <i key={index} className={valid ? `level-${strength}` : ''} />)}</div></div>
        <label>Confirmer le mot de passe<div><Icon name="lock" size={16} /><input type={showPassword ? 'text' : 'password'} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required /></div></label>
        <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Enregistrement…' : 'Définir mon mot de passe'}</button>
      </>}</form></div></div>;
}
