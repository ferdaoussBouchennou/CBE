import { useEffect, useState } from 'react';
import api from '../api/axios';
import { Button, Card, FormField } from './ui';
import './AccountProfilePage.css';

export default function AccountProfilePage({ user, onUserUpdated }) {
  const [form, setForm] = useState({ prenom: user?.prenom || '', nom: user?.nom || '', telephone: user?.telephone || '' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  useEffect(() => { api.get('/auth/me').then(response => { const data = response.data || {}; setForm({ prenom: data.prenom || '', nom: data.nom || '', telephone: data.telephone || '' }); }).catch(() => {}); }, []);
  const update = key => event => setForm(current => ({ ...current, [key]: event.target.value }));
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess('');
    try { const response = await api.patch('/auth/me', { ...form, telephone: form.telephone.trim() || null }); onUserUpdated?.(response.data); setSuccess('Profil mis à jour.'); }
    catch (e) { setError(e.response?.data?.error || 'Impossible d’enregistrer les modifications.'); }
    finally { setBusy(false); }
  };
  const valid = form.prenom.trim().length >= 2 && form.prenom.trim().length <= 50 && form.nom.trim().length >= 2 && form.nom.trim().length <= 50 && (!form.telephone.trim() || /^\+[1-9]\d{7,14}$/.test(form.telephone.trim()));
  return <section className="account-profile"><header><h1>Mon profil</h1><p>Gérez vos coordonnées professionnelles.</p></header><Card className="account-profile-card"><form onSubmit={save}>
    {error && <p className="account-profile-error" role="alert">{error}</p>}{success && <p className="account-profile-success" role="status">{success}</p>}
    <FormField label="Prénom *" htmlFor="account-first"><input id="account-first" className="ui-field-control" autoComplete="given-name" value={form.prenom} onChange={update('prenom')}/></FormField>
    <FormField label="Nom *" htmlFor="account-last"><input id="account-last" className="ui-field-control" autoComplete="family-name" value={form.nom} onChange={update('nom')}/></FormField>
    <FormField label="Adresse e-mail" htmlFor="account-email"><input id="account-email" className="ui-field-control" value={user?.email || ''} readOnly/></FormField>
    <FormField label="Téléphone" htmlFor="account-phone" help="Format international, par exemple +33123456789"><input id="account-phone" className="ui-field-control" type="tel" autoComplete="tel" value={form.telephone} onChange={update('telephone')}/></FormField>
    <div className="account-profile-actions"><Button type="submit" disabled={!valid || busy} loading={busy}>Enregistrer</Button></div>
  </form></Card></section>;
}
