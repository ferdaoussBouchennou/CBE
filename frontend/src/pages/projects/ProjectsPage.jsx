// src/pages/projects/ProjectsPage.jsx
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import NewProjectModal from './NewProjectModal';
import ProjectWorkflowModal from './ProjectWorkflowModal';
import ProjectDetailPage from './ProjectDetailPage';
import './projects.css';

export default function ProjectsPage({ user, onLogout }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState([]);
  const [partners, setPartners] = useState([]);
  const [availableManagers, setAvailableManagers] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [selectedProjectDetail, setSelectedProjectDetail] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tous');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const filterRef = useRef(null);
  const userMenuRef = useRef(null);

  // Load projects from backend
  const fetchProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/projects');
      if (Array.isArray(res.data)) {
        setProjects(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement projets:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchProjects();

    const fetchDropdowns = async () => {
      try {
        const [cRes, pRes, mRes] = await Promise.allSettled([
          api.get('/clients'),
          api.get('/partners'),
          api.get('/projects/managers')
        ]);
        if (cRes.status === 'fulfilled' && Array.isArray(cRes.value.data)) {
          setClients(cRes.value.data);
        }
        if (pRes.status === 'fulfilled' && Array.isArray(pRes.value.data)) {
          setPartners(pRes.value.data);
        }
        if (mRes.status === 'fulfilled' && Array.isArray(mRes.value.data)) {
          setAvailableManagers(mRes.value.data);
        }
      } catch (err) {
        console.error('Erreur chargement données associées:', err);
      }
    };
    fetchDropdowns();
  }, [fetchProjects]);

  // Click outside listener for dropdowns
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) {
        setShowFilterMenu(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Admin user display data
  const adminName = user ? `${user.prenom || ''} ${user.nom || ''}`.trim() || 'Nadia El Mansouri' : 'Nadia El Mansouri';
  const adminInitials = useMemo(() => {
    if (!user) return 'NE';
    const p = user.prenom?.[0] || '';
    const n = user.nom?.[0] || '';
    return (p + n).toUpperCase() || 'NE';
  }, [user]);

  // Next code generation
  const nextProjectCode = useMemo(() => {
    const num = projects.length + 26;
    return `PRJ-0${num}`;
  }, [projects]);

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (p.nom || '').toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        (p.clientNom && p.clientNom.toLowerCase().includes(q)) ||
        (p.manager && p.manager.toLowerCase().includes(q)) ||
        (p.managerNom && p.managerNom.toLowerCase().includes(q));

      const matchStatus =
        statusFilter === 'Tous' ||
        (p.statut || '').toLowerCase() === statusFilter.toLowerCase();

      return matchSearch && matchStatus;
    });
  }, [projects, search, statusFilter]);

  // Handle new project creation
  const handleProjectCreated = (newProject) => {
    setProjects((prev) => [newProject, ...prev]);
    fetchProjects();
  };

  // Handle workflow step decision update
  const handleProjectUpdated = useCallback((updatedProject) => {
    setSelectedProject(updatedProject);
    setSelectedProjectDetail((prev) =>
      prev && prev.id === updatedProject.id ? updatedProject : prev
    );
    setProjects((prev) =>
      prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
    );
  }, []);

  // Export CSV
  const handleExportCSV = () => {
    if (projects.length === 0) return;
    const headers = ['Code', 'Nom du projet', 'Client', 'Manager', 'Statut', 'Avancement', 'Échéance'];
    const rows = projects.map((p) => [
      p.code,
      `"${p.nom || ''}"`,
      `"${p.clientNom || ''}"`,
      `"${p.manager || ''}"`,
      p.statut,
      `${p.avancement || 0}%`,
      p.dateEcheance || ''
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `CBE_Projets_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Status badge class helper
  const getStatusClass = (statut) => {
    const s = (statut || '').toLowerCase();
    if (s.includes('planifi')) return 'prj-status-planifie';
    if (s.includes('cours')) return 'prj-status-en-cours';
    if (s.includes('valid')) return 'prj-status-a-valider';
    if (s.includes('termin')) return 'prj-status-termine';
    return 'prj-status-en-pause';
  };

  if (selectedProjectDetail) {
    return (
      <ProjectDetailPage
        project={selectedProjectDetail}
        onBack={() => {
          setSelectedProjectDetail(null);
          fetchProjects();
        }}
        onProjectUpdated={handleProjectUpdated}
        currentUser={user}
      />
    );
  }

  return (
    <div className="projects-page-container">
      {/* ── Topbar ─────────────────────────────────────────────── */}
      <header className="projects-topbar">
        <div className="projects-breadcrumb">
          <span className="crumb-root">Entreprise</span>
          <span className="crumb-separator">&gt;</span>
          <span className="crumb-current">Projets</span>
        </div>

        <div className="projects-topbar-actions">
          {/* Global search */}
          <div className="projects-global-search">
            <span className="search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              placeholder="Rechercher dans CBE..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="shortcut-badge">⌘ K</span>
          </div>

          {/* Notifications */}
          <button
            type="button"
            className="projects-icon-btn-header"
            title="Notifications"
          >
            <Icon name="bell" size={17} />
            <span className="projects-notification-dot" />
          </button>

          {/* User Profile */}
          <div
            ref={userMenuRef}
            className="projects-user-profile"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
          >
            <div className="projects-profile-avatar">{adminInitials}</div>
            <div className="projects-profile-info">
              <span className="projects-profile-name">{adminName}</span>
              <span className="projects-profile-role">Admin</span>
            </div>
            <Icon name="chevron" size={14} />

            {userMenuOpen && (
              <div
                className="projects-filter-menu"
                style={{ top: '100%', right: 0 }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="projects-filter-item"
                  onClick={() => {
                    setUserMenuOpen(false);
                    if (onLogout) onLogout();
                  }}
                  style={{ color: '#dc2626' }}
                >
                  <Icon name="logout" size={15} />
                  <span>Se déconnecter</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Main Content ───────────────────────────────────────── */}
      <main className="projects-main-content">
        {/* Header section: Titles & New Project Button */}
        <div className="projects-header-section">
          <div className="projects-header-titles">
            <h1>Projets</h1>
            <p>Pilotez vos projets, leurs volets et leurs workflows</p>
          </div>

          <button
            type="button"
            className="projects-btn-new"
            onClick={() => setIsModalOpen(true)}
          >
            <Icon name="plus" size={16} />
            <span>Nouveau projet</span>
          </button>
        </div>

        {/* Toolbar */}
        <div className="projects-toolbar">
          <div className="projects-search-box">
            <span className="search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="projects-toolbar-right">
            {/* Filter */}
            <div ref={filterRef} className="projects-filter-wrapper">
              <button
                type="button"
                className="projects-btn-secondary"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
              >
                <Icon name="filter" size={15} />
                <span>Filtres</span>
              </button>

              {showFilterMenu && (
                <div className="projects-filter-menu">
                  {['Tous', 'Planifié', 'En cours', 'À valider', 'Terminé'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`projects-filter-item ${statusFilter === st ? 'active' : ''}`}
                      onClick={() => {
                        setStatusFilter(st);
                        setShowFilterMenu(false);
                      }}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Export CSV */}
            <button
              type="button"
              className="projects-btn-secondary"
              onClick={handleExportCSV}
              title="Exporter au format CSV"
            >
              <Icon name="download" size={15} />
              <span>Exporter</span>
            </button>

            {/* View switcher */}
            <div className="projects-view-toggle">
              <button
                type="button"
                className={`projects-view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Vue en grille"
              >
                <Icon name="grid" size={16} />
              </button>
              <button
                type="button"
                className={`projects-view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewMode('list')}
                title="Vue en liste"
              >
                <Icon name="menu" size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Projects Cards Grid */}
        {filteredProjects.length > 0 ? (
          <div className="projects-grid">
            {filteredProjects.map((p) => {
              const initial = p.nom?.[0]?.toUpperCase() || 'P';
              return (
                <div
                  key={p.id}
                  className="prj-card"
                  onClick={() => setSelectedProjectDetail(p)}
                  style={{ cursor: 'pointer' }}
                >
                  {/* Card Header */}
                  <div className="prj-card-header">
                    <div className="prj-card-title-group">
                      <div className="prj-card-avatar">{initial}</div>
                      <div className="prj-card-titles">
                        <span className="prj-card-code">{p.code}</span>
                        <h3 className="prj-card-title">{p.nom}</h3>
                        <div className="prj-card-client">
                          <Icon name="building" size={13} />
                          <span>{p.clientNom || 'Client'}</span>
                        </div>
                      </div>
                    </div>

                    <span className={`prj-status-pill ${getStatusClass(p.statut)}`}>
                      <span className="prj-status-dot" />
                      <span>{p.statut}</span>
                    </span>
                  </div>

                  {/* Card Metadata */}
                  <div className="prj-card-meta-grid">
                    <div className="prj-meta-item">
                      <span className="prj-meta-label">Manager</span>
                      <span className="prj-meta-value">{p.managerNom || p.manager || 'Sarah Amrani'}</span>
                    </div>
                    <div className="prj-meta-item">
                      <span className="prj-meta-label">Échéance</span>
                      <span className="prj-meta-value">{p.dateEcheance || '04 juin 2027'}</span>
                    </div>
                  </div>

                  {/* Avancement global */}
                  <div className="prj-card-progress-section">
                    <div className="prj-progress-header">
                      <span className="prj-progress-label">Avancement global</span>
                      <span className="prj-progress-percent">{p.avancement || 0}%</span>
                    </div>
                    <div className="prj-progress-bar-track">
                      <div
                        className="prj-progress-bar-fill"
                        style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                      />
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="prj-card-footer">
                    <div className="prj-card-stats">
                      <span className="prj-stat-item">
                        <Icon name="check" size={13} />
                        <span>{p.tachesCount || 0} tâches</span>
                      </span>
                      <span className="prj-stat-item">
                        <Icon name="message" size={13} />
                        <span>{p.messagesCount || 0} messages</span>
                      </span>
                    </div>

                    <span className="prj-card-arrow">
                      <Icon name="arrow" size={15} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="projects-empty-state">
            <div className="projects-empty-icon">
              <Icon name="folder" size={28} />
            </div>
            <h3>{loading ? 'Chargement des projets...' : 'Aucun projet trouvé'}</h3>
            <p>
              {loading
                ? 'Connexion au serveur CBE...'
                : (search
                  ? `Aucun projet ne correspond à votre recherche « ${search} ».`
                  : 'Commencez par créer votre premier espace projet avec ses intervenants et ses workflows.')}
            </p>
            {!loading && (
              <button
                type="button"
                className="projects-btn-new"
                style={{ margin: '0 auto' }}
                onClick={() => setIsModalOpen(true)}
              >
                <Icon name="plus" size={16} />
                <span>Créer un projet</span>
              </button>
            )}
          </div>
        )}
      </main>

      {/* ── New Project Wizard Modal (4 Steps) ────────────────── */}
      <NewProjectModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onProjectCreated={handleProjectCreated}
        clients={clients}
        partners={partners}
        availableManagers={availableManagers}
        nextCode={nextProjectCode}
      />

      {/* ── Project Details & Workflow Modal ─────────────────── */}
      <ProjectWorkflowModal
        project={selectedProject}
        isOpen={!!selectedProject}
        onClose={() => setSelectedProject(null)}
        onProjectUpdated={handleProjectUpdated}
      />
    </div>
  );
}
