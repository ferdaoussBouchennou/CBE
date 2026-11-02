// src/pages/workflows/WorkflowsPage.jsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './WorkflowsPage.css';

export default function WorkflowsPage({ user, onLogout }) {
  const [workflows, setWorkflows] = useState([]);
  const [projects, setProjects] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeMenuId, setActiveMenuId] = useState(null);

  // Modal Create Workflow
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    nom: '',
    projetId: '',
    responsableId: '',
    description: '',
    dateEcheance: '',
    priorite: 'Normale',
    etapes: [
      { ordre: 1, nom: 'Cadrage', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' },
      { ordre: 2, nom: 'Production', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' },
      { ordre: 3, nom: 'Recette', roleAutorise: 'CLIENT', actionsPossibles: 'APPROUVER,REJETER' },
      { ordre: 4, nom: 'Validation', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' }
    ]
  });

  // Modal Edit Workflow
  const [editingWorkflow, setEditingWorkflow] = useState(null);
  const [editForm, setEditForm] = useState({
    nom: '',
    description: '',
    etapes: []
  });

  const [submitting, setSubmitting] = useState(false);

  // Fetch workflows
  const fetchWorkflows = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/workflows');
      setWorkflows(res.data || []);
    } catch (err) {
      console.error('Erreur chargement workflows:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch projects & managers
  const fetchAuxData = useCallback(async () => {
    try {
      const [projRes, mgrRes] = await Promise.allSettled([
        api.get('/projects'),
        api.get('/projects/managers')
      ]);
      if (projRes.status === 'fulfilled' && Array.isArray(projRes.value.data)) {
        setProjects(projRes.value.data);
      }
      if (mgrRes.status === 'fulfilled' && Array.isArray(mgrRes.value.data)) {
        setManagers(mgrRes.value.data);
      }
    } catch (err) {
      console.error('Erreur chargement projets/managers:', err);
    }
  }, []);

  useEffect(() => {
    fetchWorkflows();
    fetchAuxData();
  }, [fetchWorkflows, fetchAuxData]);

  // Click outside listener for action menus
  useEffect(() => {
    const handleClickOutside = () => setActiveMenuId(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Submit new workflow
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.nom.trim()) {
      alert('Veuillez renseigner le nom du workflow.');
      return;
    }

    try {
      setSubmitting(true);
      await api.post('/workflows', {
        nom: createForm.nom.trim(),
        description: createForm.description.trim(),
        projetId: createForm.projetId ? Number(createForm.projetId) : null,
        responsableId: createForm.responsableId ? Number(createForm.responsableId) : null,
        dateEcheance: createForm.dateEcheance || null,
        priorite: createForm.priorite,
        etapes: createForm.etapes
      });

      setIsCreateOpen(false);
      setCreateForm({
        nom: '',
        projetId: '',
        responsableId: '',
        description: '',
        dateEcheance: '',
        priorite: 'Normale',
        etapes: [
          { ordre: 1, nom: 'Cadrage', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' },
          { ordre: 2, nom: 'Production', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' },
          { ordre: 3, nom: 'Recette', roleAutorise: 'CLIENT', actionsPossibles: 'APPROUVER,REJETER' },
          { ordre: 4, nom: 'Validation', roleAutorise: 'ENTREPRISE', actionsPossibles: 'APPROUVER,REJETER' }
        ]
      });

      await fetchWorkflows();
    } catch (err) {
      console.error('Erreur création workflow:', err);
      alert(err.response?.data?.error || 'Erreur lors de la création du workflow.');
    } finally {
      setSubmitting(false);
    }
  };

  // Open Edit modal
  const handleOpenEdit = (wf) => {
    setEditingWorkflow(wf);
    setEditForm({
      nom: wf.nom || '',
      description: wf.description || '',
      etapes: wf.etapes ? JSON.parse(JSON.stringify(wf.etapes)) : []
    });
    setActiveMenuId(null);
  };

  // Submit edit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editForm.nom.trim()) return;

    try {
      setSubmitting(true);
      await api.put(`/workflows/${editingWorkflow.id}`, {
        nom: editForm.nom.trim(),
        description: editForm.description.trim(),
        etapes: editForm.etapes
      });
      setEditingWorkflow(null);
      await fetchWorkflows();
    } catch (err) {
      console.error('Erreur modification workflow:', err);
      alert(err.response?.data?.error || 'Erreur lors de la modification du modèle.');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete workflow
  const handleDelete = async (id) => {
    if (!window.confirm('Voulez-vous vraiment supprimer ce modèle de workflow ?')) return;
    try {
      await api.delete(`/workflows/${id}`);
      await fetchWorkflows();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la suppression.');
    }
  };

  // Steps helpers for Create Modal
  const handleAddCreateStep = () => {
    setCreateForm((prev) => ({
      ...prev,
      etapes: [
        ...prev.etapes,
        {
          ordre: prev.etapes.length + 1,
          nom: `Étape ${prev.etapes.length + 1}`,
          roleAutorise: 'ENTREPRISE',
          actionsPossibles: 'APPROUVER,REJETER'
        }
      ]
    }));
  };

  const handleRemoveCreateStep = (idx) => {
    setCreateForm((prev) => {
      const updated = prev.etapes.filter((_, i) => i !== idx);
      return {
        ...prev,
        etapes: updated.map((step, i) => ({ ...step, ordre: i + 1 }))
      };
    });
  };

  // Steps helpers for Edit Modal
  const handleAddEditStep = () => {
    setEditForm((prev) => ({
      ...prev,
      etapes: [
        ...prev.etapes,
        {
          ordre: prev.etapes.length + 1,
          nom: `Étape ${prev.etapes.length + 1}`,
          roleAutorise: 'ENTREPRISE',
          actionsPossibles: 'APPROUVER,REJETER'
        }
      ]
    }));
  };

  const handleRemoveEditStep = (idx) => {
    setEditForm((prev) => {
      const updated = prev.etapes.filter((_, i) => i !== idx);
      return {
        ...prev,
        etapes: updated.map((step, i) => ({ ...step, ordre: i + 1 }))
      };
    });
  };

  const adminName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() || 'Nadia El Mansouri' : 'Nadia El Mansouri';
  const adminInitials = useMemo(() => {
    if (!user) return 'NM';
    const p = user.prenom?.[0] || '';
    const n = user.nom?.[0] || '';
    return (p + n).toUpperCase() || 'NM';
  }, [user]);

  return (
    <div className="wf-page-container">
      {/* ── Top Bar ── */}
      <header className="wf-topbar">
        <div className="wf-breadcrumb">
          <span className="crumb-root">Entreprise</span>
          <span className="crumb-separator">&gt;</span>
          <span className="crumb-current">Workflows</span>
        </div>

        <div className="wf-topbar-actions">
          <div className="wf-global-search">
            <span className="wf-search-icon">
              <Icon name="search" size={14} />
            </span>
            <input type="text" placeholder="Rechercher dans CBE..." />
          </div>

          <div style={{ color: '#64748b', cursor: 'pointer' }}>
            <Icon name="bell" size={18} />
          </div>

          <div className="wf-user-badge">
            <div className="wf-avatar">{adminInitials}</div>
            <div className="wf-user-info">
              <span className="wf-user-name">{adminName}</span>
              <span className="wf-user-role">Admin</span>
            </div>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="wf-main-content">
        {/* Header Title Row */}
        <div className="wf-header-row">
          <div>
            <div className="wf-category-tag">AUTOMATISATION</div>
            <h1 className="wf-title">Workflows</h1>
            <p className="wf-desc">Créez des modèles d'étapes adaptés à chaque volet.</p>
          </div>
          <button
            type="button"
            className="wf-btn-primary"
            onClick={() => setIsCreateOpen(true)}
          >
            <Icon name="plus" size={15} />
            <span>+ Nouveau workflow</span>
          </button>
        </div>

        {/* Informative Banner */}
        <div className="wf-banner">
          <div className="wf-banner-icon">
            <Icon name="shield" size={20} />
          </div>
          <div>
            <h3 className="wf-banner-title">Des workflows indépendants</h3>
            <p className="wf-banner-text">
              Chaque volet client ou partenaire progresse selon son propre cycle de validation.
            </p>
          </div>
        </div>

        {/* Cards Grid */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
            Chargement des modèles de workflow...
          </div>
        ) : workflows.length > 0 ? (
          <div className="wf-cards-grid">
            {workflows.map((wf) => {
              const steps = wf.etapes || [];
              return (
                <div key={wf.id} className="wf-card">
                  <div>
                    {/* Header with icon & dots */}
                    <div className="wf-card-header">
                      <div className="wf-card-header-left">
                        <div className="wf-card-icon">
                          <Icon name="filter" size={18} />
                        </div>
                        <div>
                          <h2 className="wf-card-title">{wf.nom}</h2>
                          <p className="wf-card-usage">
                            Utilisé dans {wf.projetsCount || 0} projet{wf.projetsCount > 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="wf-card-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="wf-btn-dots"
                          onClick={() => setActiveMenuId(activeMenuId === wf.id ? null : wf.id)}
                        >
                          •••
                        </button>
                        {activeMenuId === wf.id && (
                          <div className="wf-dropdown-menu">
                            <button
                              type="button"
                              className="wf-dropdown-item"
                              onClick={() => handleOpenEdit(wf)}
                            >
                              Modifier
                            </button>
                            <button
                              type="button"
                              className="wf-dropdown-item danger"
                              onClick={() => handleDelete(wf.id)}
                            >
                              Supprimer
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Sequential steps timeline */}
                    <div className="wf-steps-list">
                      {steps.map((st, idx) => {
                        const isFirstTwo = idx < 2; // For visual checkmarks like in mockup
                        return (
                          <div key={idx} className="wf-step-row">
                            <div className={`wf-step-circle ${isFirstTwo ? 'done' : 'pending'}`}>
                              {isFirstTwo ? '✓' : st.ordre || idx + 1}
                            </div>
                            <div className="wf-step-info">
                              <span className="wf-step-name">{st.nom}</span>
                              <span className="wf-step-role">{st.roleAutorise || 'ENTREPRISE'}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom Edit Model Button */}
                  <button
                    type="button"
                    className="wf-btn-edit-model"
                    onClick={() => handleOpenEdit(wf)}
                  >
                    Modifier le modèle
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '60px 20px',
              textAlign: 'center',
              color: '#64748b'
            }}
          >
            <Icon name="workflow" size={36} />
            <h3 style={{ margin: '12px 0 6px 0', color: '#0f172a' }}>Aucun modèle de workflow</h3>
            <p style={{ margin: 0, fontSize: '14px' }}>
              Créez votre premier modèle de workflow pour automatiser la progression des volets.
            </p>
          </div>
        )}
      </main>

      {/* ── Modal: NOUVEL ÉLÉMENT > workflow ── */}
      {isCreateOpen && (
        <div className="wf-modal-backdrop" onClick={() => setIsCreateOpen(false)}>
          <div className="wf-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="wf-modal-header">
              <div>
                <div className="wf-modal-tag">NOUVEL ÉLÉMENT</div>
                <h2 className="wf-modal-title">workflow</h2>
              </div>
              <button
                type="button"
                className="wf-modal-close-btn"
                onClick={() => setIsCreateOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit}>
              <div className="wf-modal-body">
                {/* Intitulé */}
                <div className="wf-form-group">
                  <label>Intitulé *</label>
                  <input
                    type="text"
                    required
                    placeholder="Nom du workflow"
                    value={createForm.nom}
                    onChange={(e) => setCreateForm({ ...createForm, nom: e.target.value })}
                  />
                </div>

                {/* Projet & Responsable */}
                <div className="wf-form-row">
                  <div className="wf-form-group">
                    <label>Projet / organisation</label>
                    <select
                      value={createForm.projetId}
                      onChange={(e) => setCreateForm({ ...createForm, projetId: e.target.value })}
                    >
                      <option value="">Sélectionner un projet...</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nom}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="wf-form-group">
                    <label>Responsable</label>
                    <select
                      value={createForm.responsableId}
                      onChange={(e) => setCreateForm({ ...createForm, responsableId: e.target.value })}
                    >
                      <option value="">Sélectionner un responsable...</option>
                      {managers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.prenom} {m.nom}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Description */}
                <div className="wf-form-group">
                  <label>Description</label>
                  <textarea
                    rows={3}
                    placeholder="Ajoutez les informations utiles..."
                    value={createForm.description}
                    onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  />
                </div>

                {/* Date d'échéance & Priorité */}
                <div className="wf-form-row">
                  <div className="wf-form-group">
                    <label>Date d'échéance</label>
                    <input
                      type="date"
                      value={createForm.dateEcheance}
                      onChange={(e) => setCreateForm({ ...createForm, dateEcheance: e.target.value })}
                    />
                  </div>

                  <div className="wf-form-group">
                    <label>Priorité</label>
                    <select
                      value={createForm.priorite}
                      onChange={(e) => setCreateForm({ ...createForm, priorite: e.target.value })}
                    >
                      <option value="Basse">Basse</option>
                      <option value="Normale">Normale</option>
                      <option value="Haute">Haute</option>
                      <option value="Urgente">Urgente</option>
                    </select>
                  </div>
                </div>

                {/* Configurer les étapes du modèle */}
                <div className="wf-steps-configurator">
                  <div className="wf-steps-config-title">
                    <span>Étapes du cycle de validation ({createForm.etapes.length})</span>
                    <button
                      type="button"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#0284c7',
                        fontWeight: 600,
                        cursor: 'pointer',
                        fontSize: '12px'
                      }}
                      onClick={handleAddCreateStep}
                    >
                      + Ajouter une étape
                    </button>
                  </div>
                  {createForm.etapes.map((step, idx) => (
                    <div key={idx} className="wf-step-input-row">
                      <span style={{ fontSize: '12px', fontWeight: 600, width: '20px', color: '#64748b' }}>
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={step.nom}
                        placeholder="Nom de l'étape"
                        onChange={(e) => {
                          const val = e.target.value;
                          setCreateForm((prev) => {
                            const newSteps = [...prev.etapes];
                            newSteps[idx].nom = val;
                            return { ...prev, etapes: newSteps };
                          });
                        }}
                      />
                      <select
                        style={{ padding: '6px 8px', fontSize: '12px', borderRadius: '6px' }}
                        value={step.roleAutorise}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCreateForm((prev) => {
                            const newSteps = [...prev.etapes];
                            newSteps[idx].roleAutorise = val;
                            return { ...prev, etapes: newSteps };
                          });
                        }}
                      >
                        <option value="ENTREPRISE">Entreprise</option>
                        <option value="CLIENT">Client</option>
                        <option value="PARTENAIRE">Partenaire</option>
                      </select>
                      {createForm.etapes.length > 2 && (
                        <button
                          type="button"
                          className="wf-btn-del-step"
                          onClick={() => handleRemoveCreateStep(idx)}
                          title="Supprimer cette étape"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="wf-modal-footer">
                <button
                  type="button"
                  className="wf-btn-cancel"
                  onClick={() => setIsCreateOpen(false)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="wf-btn-submit"
                  disabled={submitting}
                >
                  {submitting ? 'Création...' : 'Créer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: MODIFIER LE MODÈLE ── */}
      {editingWorkflow && (
        <div className="wf-modal-backdrop" onClick={() => setEditingWorkflow(null)}>
          <div className="wf-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="wf-modal-header">
              <div>
                <div className="wf-modal-tag">CONFIGURATION</div>
                <h2 className="wf-modal-title">Modifier le modèle</h2>
              </div>
              <button
                type="button"
                className="wf-modal-close-btn"
                onClick={() => setEditingWorkflow(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditSubmit}>
              <div className="wf-modal-body">
                <div className="wf-form-group">
                  <label>Nom du modèle *</label>
                  <input
                    type="text"
                    required
                    value={editForm.nom}
                    onChange={(e) => setEditForm({ ...editForm, nom: e.target.value })}
                  />
                </div>

                <div className="wf-form-group">
                  <label>Description</label>
                  <textarea
                    rows={3}
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  />
                </div>

                <div className="wf-steps-configurator">
                  <div className="wf-steps-config-title">
                    <span>Étapes du modèle ({editForm.etapes.length})</span>
                    <button
                      type="button"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#0284c7',
                        fontWeight: 600,
                        cursor: 'pointer',
                        fontSize: '12px'
                      }}
                      onClick={handleAddEditStep}
                    >
                      + Ajouter une étape
                    </button>
                  </div>
                  {editForm.etapes.map((step, idx) => (
                    <div key={idx} className="wf-step-input-row">
                      <span style={{ fontSize: '12px', fontWeight: 600, width: '20px', color: '#64748b' }}>
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={step.nom}
                        placeholder="Nom de l'étape"
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditForm((prev) => {
                            const newSteps = [...prev.etapes];
                            newSteps[idx].nom = val;
                            return { ...prev, etapes: newSteps };
                          });
                        }}
                      />
                      <select
                        style={{ padding: '6px 8px', fontSize: '12px', borderRadius: '6px' }}
                        value={step.roleAutorise}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditForm((prev) => {
                            const newSteps = [...prev.etapes];
                            newSteps[idx].roleAutorise = val;
                            return { ...prev, etapes: newSteps };
                          });
                        }}
                      >
                        <option value="ENTREPRISE">Entreprise</option>
                        <option value="CLIENT">Client</option>
                        <option value="PARTENAIRE">Partenaire</option>
                      </select>
                      {editForm.etapes.length > 2 && (
                        <button
                          type="button"
                          className="wf-btn-del-step"
                          onClick={() => handleRemoveEditStep(idx)}
                          title="Supprimer cette étape"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="wf-modal-footer">
                <button
                  type="button"
                  className="wf-btn-cancel"
                  onClick={() => setEditingWorkflow(null)}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="wf-btn-submit"
                  disabled={submitting}
                >
                  {submitting ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
