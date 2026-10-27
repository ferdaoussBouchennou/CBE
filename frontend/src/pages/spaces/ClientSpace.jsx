// src/pages/spaces/ClientSpace.jsx
import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import ProjectDetailPage from '../projects/ProjectDetailPage';
import './ClientSpace.css';

export default function ClientSpace({ user, onLogout }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  const fetchClientProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/projects');
      if (Array.isArray(res.data)) {
        setProjects(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement projets client:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClientProjects();
  }, [fetchClientProjects]);

  if (selectedProject) {
    return (
      <ProjectDetailPage
        project={selectedProject}
        onBack={() => {
          setSelectedProject(null);
          fetchClientProjects();
        }}
        onProjectUpdated={(updated) => {
          setSelectedProject(updated);
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
        currentUser={user}
      />
    );
  }

  const clientFullName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() : 'Client CBE';
  const enterpriseName = user?.nomEntreprise || user?.raisonSociale || 'Votre Espace';

  return (
    <div className="client-space-container">
      {/* ── Top Header ────────────────────────────────────────── */}
      <header className="client-header">
        <div className="client-header-brand">
          <div className="client-logo-badge">CBE</div>
          <div>
            <h1 className="client-header-title">Espace Client</h1>
            <p className="client-header-subtitle">
              {enterpriseName} · Suivi des projets et validation des étapes
            </p>
          </div>
        </div>

        <div className="client-header-user">
          <div className="client-avatar">
            {(user?.prenom?.[0] || 'C') + (user?.nom?.[0] || 'L')}
          </div>
          <div className="client-user-meta">
            <span className="client-user-name">{clientFullName}</span>
            <span className="client-user-role">Client titulaire</span>
          </div>
          <button
            type="button"
            className="client-btn-logout"
            onClick={onLogout}
            title="Se déconnecter"
          >
            <Icon name="logout" size={15} />
            <span>Déconnexion</span>
          </button>
        </div>
      </header>

      {/* ── Main Dashboard ────────────────────────────────────── */}
      <main className="client-main">
        {/* Welcome Banner */}
        <div className="client-welcome-card">
          <div className="client-welcome-text">
            <h2>Bienvenue, {user?.prenom || 'Cher Client'} 👋</h2>
            <p>
              Retrouvez l'ensemble de vos démarches, validez vos étapes de workflow en toute sécurité
              et collaborez directement avec votre manager CBE dédié.
            </p>
          </div>
          <div className="client-welcome-privacy-tag">
            <Icon name="shield" size={15} />
            <span>Volets cloisonnés et protégés</span>
          </div>
        </div>

        {/* Projects Section Header */}
        <div className="client-section-header">
          <div>
            <h3>Mes Projets ({projects.length})</h3>
            <p>Sélectionnez un projet pour consulter son volet et valider les étapes en cours</p>
          </div>
        </div>

        {/* Projects Grid */}
        {loading ? (
          <div className="client-loading-box">
            <p>Chargement de vos projets en cours...</p>
          </div>
        ) : projects.length > 0 ? (
          <div className="client-projects-grid">
            {projects.map((p) => {
              const initial = (p.nom?.[0] || 'P').toUpperCase();
              return (
                <div
                  key={p.id}
                  className="client-project-card"
                  onClick={() => setSelectedProject(p)}
                >
                  <div className="client-prj-header">
                    <div className="client-prj-avatar">{initial}</div>
                    <div className="client-prj-titles">
                      <span className="client-prj-code">{p.code || `PRJ-0${p.id}`}</span>
                      <h4 className="client-prj-title">{p.nom}</h4>
                    </div>
                    <span className="client-prj-status-pill">
                      {p.statut || 'EN COURS'}
                    </span>
                  </div>

                  <p className="client-prj-desc">
                    {p.description || 'Suivi et coordination administrative de votre dossier.'}
                  </p>

                  <div className="client-prj-meta-grid">
                    <div>
                      <span className="client-meta-label">Manager CBE</span>
                      <span className="client-meta-value">{p.managerNom || 'Sarah Amrani'}</span>
                    </div>
                    <div>
                      <span className="client-meta-label">Échéance</span>
                      <span className="client-meta-value">{p.dateEcheance || '04 juin 2027'}</span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="client-prj-progress">
                    <div className="client-prj-progress-head">
                      <span>Progression du volet</span>
                      <strong>{p.avancement || 0}%</strong>
                    </div>
                    <div className="client-progress-track">
                      <div
                        className="client-progress-fill"
                        style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                      />
                    </div>
                  </div>

                  <div className="client-prj-footer">
                    <span>
                      {p.tachesCount || 0} tâches rattachées
                    </span>
                    <span className="client-prj-arrow">
                      Consulter le volet →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="client-empty-box">
            <div className="client-empty-icon">
              <Icon name="folder" size={32} />
            </div>
            <h4>Aucun projet actif</h4>
            <p>
              Aucun espace projet n'est actuellement rattaché à votre compte.
              Votre manager CBE créera votre volet dès le démarrage de votre mission.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
