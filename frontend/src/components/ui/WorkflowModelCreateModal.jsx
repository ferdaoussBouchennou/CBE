import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { Button } from './index';

const blankStep = () => ({ nom: '', description: '', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' });

export default function WorkflowModelCreateModal({ isOpen, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState([blankStep()]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(''); setDescription(''); setSteps([blankStep()]); setError(''); setSaving(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const dialog = document.querySelector('.prj-workflow-create-modal');
    dialog?.querySelector('input')?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key !== 'Tab' || !dialog) return;
      const items = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')];
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus(); }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => { document.removeEventListener('keydown', handleKeyDown); previousFocus?.focus?.(); };
  }, [isOpen]);

  if (!isOpen) return null;

  const updateStep = (index, key, value) => setSteps((current) => current.map((step, i) => i === index ? { ...step, [key]: value } : step));
  const submit = async (event) => {
    event.preventDefault();
    const validSteps = steps.filter((step) => step.nom.trim());
    if (!name.trim() || validSteps.length === 0) { setError('Indiquez un nom et au moins une étape.'); return; }
    setSaving(true); setError('');
    try {
      const response = await api.post('/workflow-modeles', {
        nom: name.trim(), description: description.trim(),
        etapes: validSteps.map((step, index) => ({ ...step, nom: step.nom.trim(), ordre: index + 1 }))
      });
      await onCreated?.(response.data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Impossible d’enregistrer le workflow.');
    } finally { setSaving(false); }
  };

  return <div className="prj-workflow-create-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
    <section className="prj-workflow-create-modal" role="dialog" aria-modal="true" aria-labelledby="workflow-create-title" onMouseDown={(event) => event.stopPropagation()}>
      <form onSubmit={submit}>
        <header><h2 id="workflow-create-title">Créer un workflow</h2><Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>Fermer</Button></header>
        <div className="prj-workflow-create-body">
          <label>Nom du workflow<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Description<textarea rows="2" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          <div className="prj-workflow-create-steps"><div><strong>Étapes</strong><Button type="button" variant="secondary" size="sm" onClick={() => setSteps((current) => [...current, blankStep()])}>Ajouter une étape</Button></div>
            {steps.map((step, index) => <fieldset key={index}><legend>Étape {index + 1}</legend>
              <label>Nom<input required value={step.nom} onChange={(event) => updateStep(index, 'nom', event.target.value)} /></label>
              <label>Description facultative<input value={step.description} onChange={(event) => updateStep(index, 'description', event.target.value)} /></label>
              <label>Qui valide ?<select value={step.roleAutorise} onChange={(event) => updateStep(index, 'roleAutorise', event.target.value)}><option value="ENTREPRISE">Entreprise</option><option value="CLIENT">Client du volet</option><option value="PARTENAIRE">Partenaire du volet</option></select></label>
              <label>Décisions autorisées<select value={step.actionsPossibles} onChange={(event) => updateStep(index, 'actionsPossibles', event.target.value)}><option value="APPROUVER">Approuver uniquement</option><option value="APPROUVER,REJETER">Approuver ou rejeter</option><option value="APPROUVER,REJETER,DEMANDER_MODIFICATION">Approuver, rejeter ou demander une modification</option></select></label>
              {steps.length > 1 && <Button type="button" variant="ghost" size="sm" onClick={() => setSteps((current) => current.filter((_, i) => i !== index))}>Supprimer cette étape</Button>}
            </fieldset>)}
          </div>
          {error && <p role="alert" className="prj-partner-change-error">{error}</p>}
        </div>
        <footer><Button type="button" variant="secondary" size="sm" disabled={saving} onClick={onClose}>Annuler</Button><Button type="submit" variant="primary" size="sm" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer le workflow'}</Button></footer>
      </form>
    </section>
  </div>;
}
