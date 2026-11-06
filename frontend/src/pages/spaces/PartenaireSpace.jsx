// src/pages/spaces/PartenaireSpace.jsx
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import ProjectDetailPage from '../projects/ProjectDetailPage';
import './PartenaireSpace.css';

export default function PartenaireSpace({ user, onLogout }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);

  const fetchPartnerProjects = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const res = await api.get('/projects');
      setProjects(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement projets partenaire:', err);
      setLoadError(err.response?.data?.error || 'Impossible de charger vos volets pour le moment.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPartnerProjects();
  }, [fetchPartnerProjects]);

  if (selectedProject) {
    return (
      <ProjectDetailPage
        project={selectedProject}
        onBack={() => {
          setSelectedProject(null);
          fetchPartnerProjects();
        }}
        onProjectUpdated={(updated) => {
          setSelectedProject(updated);
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
        currentUser={user}
      />
    );
  }

  const partnerFullName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() : 'Partenaire CBE';
  const enterpriseName = user?.nomEntreprise || user?.raisonSociale || 'Espace Partenaire';

  return (
    <div className="partner-space-container">
      {/* ── Top Header ────────────────────────────────────────── */}
      <header className="partner-header">
        <div className="partner-header-brand">
          <div className="partner-logo-badge">CBE</div>
          <div>
            <h1 className="partner-header-title">Espace Partenaire</h1>
          <p className="partner-header-subtitle">
              {enterpriseName} · Vos projets et volets de collaboration
            </p>
          </div>
        </div>

        <div className="partner-header-user">
          <div className="partner-avatar">
            {(user?.prenom?.[0] || 'P') + (user?.nom?.[0] || 'A')}
          </div>
          <div className="partner-user-meta">
            <span className="partner-user-name">{partnerFullName}</span>
            <span className="partner-user-role">Partenaire</span>
          </div>
          <button
            type="button"
            className="partner-btn-logout"
            onClick={onLogout}
            title="Se déconnecter"
          >
            <Icon name="logout" size={15} />
            <span>Déconnexion</span>
          </button>
        </div>
      </header>

      {/* ── Main Dashboard ────────────────────────────────────── */}
      <main className="partner-main">
        {/* Welcome Banner */}
        <div className="partner-welcome-card">
          <div className="partner-welcome-text">
            <h2>Bienvenue, {user?.prenom || 'Cher Partenaire'}</h2>
            <p>
              Consultez vos volets techniques, suivez vos étapes de livraison,
              et collaborez avec l’équipe CBE dans votre espace dédié.
            </p>
          </div>
          <div className="partner-welcome-privacy-tag">
            <Icon name="shield" size={15} />
            <span>Accès limité à vos volets</span>
          </div>
        </div>

        {/* Projects Section Header */}
        <div className="partner-section-header">
          <div>
            <h3>Mes Volets Partenaires ({projects.length})</h3>
            <p>Sélectionnez un projet pour ouvrir votre volet dédié, suivre les étapes et demander une révision si besoin</p>
          </div>
        </div>

        {/* Projects Grid */}
        {loading ? (
          <div className="partner-projects-grid" aria-label="Chargement des projets">
            {[1, 2, 3].map((item) => <div key={item} className="partner-project-skeleton" />)}
          </div>
        ) : loadError ? (
          <div className="partner-empty-box partner-load-error" role="alert">
            <div className="partner-empty-icon"><Icon name="alertCircle" size={28} /></div>
            <h4>Chargement impossible</h4>
            <p>{loadError}</p>
            <button type="button" className="partner-btn-retry" onClick={fetchPartnerProjects}>Réessayer</button>
          </div>
        ) : projects.length > 0 ? (
          <div className="partner-projects-grid">
            {projects.map((p) => {
              const initial = (p.nom?.[0] || 'P').toUpperCase();
              const partnerVolet = (p.volets || []).find((v) => v.type === 'PARTENAIRE');
              const hasPendingValidation = (partnerVolet?.etapes || []).some((e) => {
                const st = (e.statut || '').toUpperCase();
                if (st === 'VALIDEE' || st === 'REFUSEE') return false;
                const r = (e.roleAutorise || '').toUpperCase();
                const val = (e.validateur || '').toUpperCase();
                if (r.includes('DOUBLE') || val.includes('DOUBLE')) return !e.valideParTiers;
                return r === 'PARTENAIRE' || val.includes('PARTENAIRE');
              });

                const progressLevel = Math.min(100, Math.max(0, Math.round((p.avancement || 0) / 10) * 10));
                const projectStatus = (p.statut || '').toUpperCase();
                const statusLabel = projectStatus === 'EN_PAUSE' ? 'En pause' : ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(projectStatus) ? 'Clôturé' : 'Actif';
                return (
                <button
                  key={p.id}
                  className="partner-project-card"
                  onClick={() => setSelectedProject(p)}
                  type="button"
                  aria-label={`Ouvrir le projet ${p.code || ''} ${p.nom || ''}`}
                >
                  <div className="partner-prj-header">
                    <div className="partner-prj-avatar">{initial}</div>
                    <div className="partner-prj-titles">
                      <span className="partner-prj-code">{p.code || `PRJ-0${p.id}`}</span>
                      <h4 className="partner-prj-title">{p.nom}</h4>
                    </div>
                    <span className={`partner-prj-status-pill ${statusLabel === 'Clôturé' ? 'closed' : statusLabel === 'En pause' ? 'paused' : 'active'}`}>
                      {statusLabel}
                    </span>
                  </div>

                  {hasPendingValidation && (
                    <div className="partner-pending-note">
                      <Icon name="alertCircle" size={13} />
                      <span>Validation requise sur vos étapes</span>
                    </div>
                  )}

                  <p className="partner-prj-desc">
                    {p.description || 'Prestations techniques et coordination opérationnelle.'}
                  </p>

                  <div className="partner-prj-meta-grid">
                    <div>
                      <span className="partner-meta-label">Manager CBE</span>
                      <span className="partner-meta-value">{p.managerNom || 'Équipe CBE'}</span>
                    </div>
                    <div>
                      <span className="partner-meta-label">Échéance</span>
                      <span className="partner-meta-value">{p.dateEcheance || p.dateFin || 'Non définie'}</span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="partner-prj-progress">
                    <div className="partner-prj-progress-head">
                      <span>Étapes validées</span>
                      <strong>{p.avancement || 0}%</strong>
                    </div>
                    <div className="partner-progress-track">
                      <div className={`partner-progress-fill progress-${progressLevel}`} />
                    </div>
                  </div>

                  <div className="partner-prj-footer">
                    <span>
                      {(partnerVolet?.etapes || []).length} étape(s) de workflow
                    </span>
                    <span className="partner-prj-arrow">
                      Consulter votre volet →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="partner-empty-box">
            <div className="partner-empty-icon">
              <Icon name="folder" size={32} />
            </div>
            <h4>Aucun volet partenaire assigné</h4>
            <p>
              Aucun volet de projet ne vous est actuellement assigné.
              L'entreprise CBE vous notifiera dès qu'une mission sera planifiée.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
