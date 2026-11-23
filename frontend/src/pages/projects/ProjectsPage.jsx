import Navbar from '../../components/Navbar';
// src/pages/projects/ProjectsPage.jsx
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import { Pagination } from '../../components/ui';
import NewProjectModal from './NewProjectModal';
import ProjectWorkflowModal from './ProjectWorkflowModal';
import ProjectDetailPage from './ProjectDetailPage';
import './projects.css';

const fmtDate = (d) => {
  if (!d) return null;
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
};

function uniqueManagerNames(project) {
  const names = Array.isArray(project?.managers) ? project.managers : [];
  const ids = Array.isArray(project?.managerIds) ? project.managerIds : [];
  if (ids.length) {
    const seen = new Set();
    return ids.reduce((unique, id, index) => {
      const key = String(id);
      if (!seen.has(key)) {
        seen.add(key);
        if (names[index]) unique.push(names[index]);
      }
      return unique;
    }, []);
  }
  return [...new Map(names.filter(Boolean).map((name) => [String(name).trim().toLocaleLowerCase('fr'), name])).values()];
}

export default function ProjectsPage({ user, onLogout, initialProjectId, initialTab, onNavigationConsumed }) {
  const isManager = (user?.profil || '').toUpperCase() === 'MANAGER';
  const isAdmin = (user?.role || '').toUpperCase() === 'ENTREPRISE' && (user?.profil || '').toUpperCase() === 'ADMIN';
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState([]);
  const [partners, setPartners] = useState([]);
  const [availableManagers, setAvailableManagers] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [selectedProjectDetail, setSelectedProjectDetail] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tous');
  const [clientFilter, setClientFilter] = useState('');
  const [managerFilter, setManagerFilter] = useState('');
  const [partnerFilter, setPartnerFilter] = useState('');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 9;

  const filterRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, clientFilter, managerFilter, partnerFilter]);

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
          api.get('/clients', { params: { assignable: true } }),
          api.get('/partners', { params: { assignable: true } }),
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

  useEffect(() => {
    if (!initialProjectId || loading) return;
    let active = true;
    api.get(`/projects/${initialProjectId}`).then((response) => {
      if (active) { setSelectedProjectDetail(response.data); setSelectedProject(response.data); onNavigationConsumed?.(); }
    }).catch((error) => console.error('Ouverture du projet impossible:', error));
    return () => { active = false; };
  }, [initialProjectId, loading]);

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
    let max = 0;
    (projects || []).forEach((p) => {
      const match = String(p.code || '').match(/^PRJ-(\d+)$/i);
      if (match) max = Math.max(max, parseInt(match[1], 10));
    });
    return `PRJ-${String(max + 1).padStart(3, '0')}`;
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
        (p.managerNom && p.managerNom.toLowerCase().includes(q)) ||
        (p.managers || []).some((name) => name.toLowerCase().includes(q));

      const s = (p.statut || '').toUpperCase();
      const matchStatus =
        statusFilter === 'Tous' ||
        (statusFilter === 'Actif' && (s === 'ACTIF' || s === 'EN_COURS')) ||
        (statusFilter === 'En pause' && s === 'EN_PAUSE') ||
        (statusFilter === 'Archivé' && ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(s));

      const matchClient = !clientFilter || String(p.clientId) === clientFilter;
      const matchManager = !managerFilter || (p.managerIds || []).map(String).includes(managerFilter);
      const matchPartner = !partnerFilter || (p.partenaires || []).some((partner) => String(partner.id) === partnerFilter);
      return matchSearch && matchStatus && matchClient && matchManager && matchPartner;
    });
  }, [projects, search, statusFilter, clientFilter, managerFilter, partnerFilter]);

  // Status counts for tabs
  const statusCounts = useMemo(() => {
    let actif = 0;
    let pause = 0;
    let archive = 0;
    projects.forEach((p) => {
      const s = (p.statut || '').toUpperCase();
      if (s === 'EN_PAUSE') pause++;
      else if (['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(s)) archive++;
      else actif++;
    });
    return {
      tous: projects.length,
      actif,
      pause,
      archive,
    };
  }, [projects]);

  // Fast toggle archive / unarchive project
  const handleToggleArchiveProject = async (e, p) => {
    e.stopPropagation();
    const s = (p.statut || '').toUpperCase();
    const isArchived = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(s);

    if (isArchived) {
      if (!window.confirm(`Voulez-vous réactiver le projet « ${p.nom} » ? Le projet redeviendra Actif.`)) return;
      try {
        const res = await api.patch(`/projects/${p.id}/status`, { statut: 'ACTIF' });
        handleProjectUpdated(res.data);
      } catch (err) {
        alert(err.response?.data?.error || 'Erreur lors de la réactivation du projet');
      }
    } else {
      // Pour archiver, on redirige vers le détail du projet dans l'onglet Livrables et clôture
      if (window.confirm(`Pour archiver le projet « ${p.nom} », il doit d'abord être formellement clôturé via la validation de ses livrables et tâches.\n\nSouhaitez-vous ouvrir l'espace de clôture ?`)) {
        setSelectedProject(null);
        setSelectedProjectDetail(p);
      }
    }
  };

  // Handle new project creation
  const handleProjectCreated = (newProject) => {
    setProjects((prev) => [newProject, ...prev]);
    fetchProjects();
  };

  // Handle workflow step decision update
  const handleProjectUpdated = useCallback((updatedProject) => {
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
    const headers = ['Code', 'Nom du projet', 'Client', 'Managers', 'Partenaires', 'Statut', 'Avancement', 'Échéance'];
    const rows = projects.map((p) => [
      p.code,
      `"${p.nom || ''}"`,
      `"${p.clientNom || ''}"`,
      `"${(p.managers || []).join('; ')}"`,
      (p.partenaires || []).length,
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
    const s = (statut || '').toUpperCase();
    if (s === 'EN_PAUSE') return 'prj-status-en-pause';
    if (['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(s)) return 'prj-status-archive';
    return 'prj-status-actif';
  };

  const getStatusLabel = (statut) => {
    const s = (statut || '').toUpperCase();
    if (s === 'EN_PAUSE') return 'En pause';
    if (['ARCHIVE', 'CLOTURE', 'TERMINE'].includes(s)) return 'Archivé';
    return 'Actif';
  };

  if (selectedProjectDetail) {
    return (
      <ProjectDetailPage
        project={selectedProjectDetail}
        onBack={() => {
          setSelectedProjectDetail(null);
          setSelectedProject(null);
          fetchProjects();
        }}
        onProjectUpdated={handleProjectUpdated}
        currentUser={user}
        initialTab={initialTab}
      />
    );
  }

  return (
    <div className="projects-page-container">
      {/* ── Topbar ─────────────────────────────────────────────── */}
      <Navbar currentTitle="Projets" user={user} onLogout={onLogout} />

      {/* ── Main Content ───────────────────────────────────────── */}
      <main className="projects-main-content">
        {/* Header section: Titles & New Project Button */}
        <div className="projects-header-section">
          <div className="projects-header-titles">
            <h1>{isManager ? 'Mes projets' : 'Projets'}</h1>
            <p>
              {isManager
                ? 'Uniquement les projets qui vous sont assignés, avec leurs volets et workflows.'
                : 'Pilotez l’ensemble des projets de l’entreprise, leurs volets et leurs workflows.'}
            </p>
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

        {/* ── Status Navigation Tabs (Tous, Actifs, En pause, Archivés) ── */}
        <div className="projects-status-tabs">
          <button
            type="button"
            className={`prj-tab ${statusFilter === 'Tous' ? 'active' : ''}`}
            onClick={() => setStatusFilter('Tous')}
          >
            <Icon name="grid" size={15} />
            <span>Tous les projets</span>
            <span className="prj-tab-badge">{statusCounts.tous}</span>
          </button>
          <button
            type="button"
            className={`prj-tab prj-tab--actif ${statusFilter === 'Actif' ? 'active' : ''}`}
            onClick={() => setStatusFilter('Actif')}
          >
            <span className="prj-tab-dot dot-actif" />
            <span>Actifs</span>
            <span className="prj-tab-badge">{statusCounts.actif}</span>
          </button>
          <button
            type="button"
            className={`prj-tab prj-tab--pause ${statusFilter === 'En pause' ? 'active' : ''}`}
            onClick={() => setStatusFilter('En pause')}
          >
            <span className="prj-tab-dot dot-pause" />
            <span>En pause</span>
            <span className="prj-tab-badge">{statusCounts.pause}</span>
          </button>
          <button
            type="button"
            className={`prj-tab prj-tab--archive ${statusFilter === 'Archivé' ? 'active' : ''}`}
            onClick={() => setStatusFilter('Archivé')}
          >
            <Icon name="archive" size={15} />
            <span>Archivés</span>
            <span className="prj-tab-badge">{statusCounts.archive}</span>
          </button>
        </div>

        {/* ── Archive Notice Banner when Archived Tab is Active ── */}
        {statusFilter === 'Archivé' && (
          <div className="projects-archive-banner">
            <div className="projects-archive-banner-icon">
              <Icon name="archive" size={24} />
            </div>
            <div className="projects-archive-banner-body">
              <h3>Dossiers & Projets Archivés ({statusCounts.archive})</h3>
              <p>
                Vous consultez l'espace d'archivage. Les projets clôturés sont conservés ici en lecture seule pour consultation et audit historique.
                Vous pouvez réactiver un projet à tout moment en cliquant sur « Réactiver ».
              </p>
            </div>
          </div>
        )}

        {/* Toolbar */}
        <div className="projects-toolbar">
          <div className="projects-search-box">
            <span className="search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              type="text"
              placeholder="Rechercher par nom, code, client, manager..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {isAdmin && <div className="projects-assignment-filters">
            <select aria-label="Filtrer par client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="">Tous les clients</option>
              {clients.map((client) => <option key={client.id} value={client.id}>{client.raisonSociale || `${client.prenom} ${client.nom}`}</option>)}
            </select>
            <select aria-label="Filtrer par manager" value={managerFilter} onChange={(e) => setManagerFilter(e.target.value)}>
              <option value="">Tous les managers</option>
              {availableManagers.map((manager) => <option key={manager.id} value={manager.id}>{manager.nom}</option>)}
            </select>
            <select aria-label="Filtrer par partenaire" value={partnerFilter} onChange={(e) => setPartnerFilter(e.target.value)}>
              <option value="">Tous les partenaires</option>
              {partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.raisonSociale || `${partner.prenom} ${partner.nom}`}</option>)}
            </select>
          </div>}

          <div className="projects-toolbar-right">
            {/* Filter */}
            <div ref={filterRef} className="projects-filter-wrapper">
              <button
                type="button"
                className="projects-btn-secondary"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
              >
                <Icon name="filter" size={15} />
                <span>Statut : {statusFilter}</span>
              </button>

              {showFilterMenu && (
                <div className="projects-filter-menu">
                  {['Tous', 'Actif', 'En pause', 'Archivé'].map((st) => (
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

        {/* Projects View : Cards Grid OR List Table */}
        {filteredProjects.length > 0 ? (
          <>
            {viewMode === 'list' ? (
              <div className="projects-list-wrap">
                <table className="projects-list-table">
                  <thead>
                    <tr>
                      <th>Projet</th>
                      <th>Client</th>
                      <th>Managers</th>
                      <th>Partenaires</th>
                      <th>Statut</th>
                      <th>Avancement</th>
                      <th>Échéance</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProjects.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((p) => {
                      const initial = p.nom?.[0]?.toUpperCase() || 'P';
                    const managers = uniqueManagerNames(p);
                    const isArchived = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes((p.statut || '').toUpperCase());
                    return (
                      <tr
                        key={p.id}
                        className="projects-list-row"
                        onClick={() => { setSelectedProject(null); setSelectedProjectDetail(p); }}
                      >
                        <td>
                          <div className="prj-table-identity">
                            <div className="prj-card-avatar" style={{ width: '36px', height: '36px', fontSize: '13px' }}>{initial}</div>
                            <div>
                              <span className="prj-card-code">{p.code}</span>
                              <strong className="prj-table-name">{p.nom}</strong>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="prj-table-cell-icon">
                            <Icon name="building" size={13} />
                            <span>{p.clientNom || 'Client non renseigné'}</span>
                          </div>
                        </td>
                        <td>
                          <span title={managers.join(', ')}>
                            {managers.length > 0 ? managers.slice(0, 2).join(', ') : 'Aucun'}
                          </span>
                        </td>
                        <td>
                          <span className="prj-table-partner-count">{(p.partenaires || []).length}</span>
                        </td>
                        <td>
                          <span className={`prj-status-pill ${getStatusClass(p.statut)}`}>
                            <span className="prj-status-dot" />
                            <span>{getStatusLabel(p.statut)}</span>
                          </span>
                        </td>
                        <td style={{ minWidth: '130px' }}>
                          <div className="prj-table-progress">
                            <div className="prj-table-progress-bar">
                              <div
                                className="prj-table-progress-fill"
                                style={{ width: `${Math.min(100, Math.max(0, p.avancement || 0))}%` }}
                              />
                            </div>
                            <small>{p.avancement || 0}%</small>
                          </div>
                        </td>
                        <td>
                          <small className="prj-table-date">{fmtDate(p.dateEcheance) || '—'}</small>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="prj-table-actions" onClick={(e) => e.stopPropagation()}>
                            {isArchived && (
                              <button
                                type="button"
                                className="prj-card-archive-btn is-archived"
                                onClick={(e) => handleToggleArchiveProject(e, p)}
                                title="Réactiver le projet"
                              >
                                <Icon name="refresh" size={13} />
                                <span>Réactiver</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="projects-btn-table-view"
                              onClick={() => { setSelectedProject(null); setSelectedProjectDetail(p); }}
                            >
                              Détails →
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="projects-grid">
              {filteredProjects.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((p) => {
                const initial = p.nom?.[0]?.toUpperCase() || 'P';
                const managers = uniqueManagerNames(p);
                const isArchived = ['ARCHIVE', 'CLOTURE', 'TERMINE'].includes((p.statut || '').toUpperCase());
                return (
                  <div
                    key={p.id}
                    className={`prj-card ${isArchived ? 'prj-card--archived' : ''}`}
                    onClick={() => { setSelectedProject(null); setSelectedProjectDetail(p); }}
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

                      <div className="prj-card-header-actions" onClick={(e) => e.stopPropagation()}>
                        <span className={`prj-status-pill ${getStatusClass(p.statut)}`}>
                          <span className="prj-status-dot" />
                          <span>{getStatusLabel(p.statut)}</span>
                        </span>
                        {isArchived && (
                          <button
                            type="button"
                            className="prj-card-archive-btn is-archived"
                            onClick={(e) => handleToggleArchiveProject(e, p)}
                            title="Réactiver le projet"
                          >
                            <Icon name="refresh" size={13} />
                            <span>Réactiver</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Card Metadata */}
                    <div className="prj-card-meta-grid">
                      <div className="prj-meta-item">
                        <span className="prj-meta-label">Managers</span>
                        <span className="prj-meta-value" title={managers.join(', ')}>
                          {managers.length > 0
                            ? `${managers.slice(0, 2).join(', ')}${managers.length > 2 ? ` +${managers.length - 2}` : ''}`
                            : 'Aucun manager'}
                        </span>
                      </div>
                      <div className="prj-meta-item">
                        <span className="prj-meta-label">Partenaires</span>
                        <span className="prj-meta-value">{(p.partenaires || []).length}</span>
                      </div>
                      <div className="prj-meta-item">
                        <span className="prj-meta-label">Échéance</span>
                        <span className="prj-meta-value">{p.dateEcheance || 'Non définie'}</span>
                      </div>
                    </div>

                    {/* Avancement global */}
                    <div className="prj-card-progress-section">
                      <div className="prj-progress-header">
                        <span className="prj-progress-label">Étapes validées</span>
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
          )}
          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(filteredProjects.length / pageSize)}
            onPageChange={setCurrentPage}
            totalItems={filteredProjects.length}
            pageSize={pageSize}
            label="projets"
          />
        </>
      ) : (
          statusFilter === 'Archivé' ? (
            <div className="projects-empty-state projects-empty-archive">
              <div className="projects-empty-icon archive-icon">
                <Icon name="archive" size={32} />
              </div>
              <h3>Aucun projet archivé</h3>
              <p>
                Tous vos projets sont actuellement actifs ou en pause. Lorsqu'un projet est clôturé ou terminé, vous pouvez le classer ici en cliquant sur le bouton « Archiver » de sa fiche ou depuis les détails du projet.
              </p>
              <button
                type="button"
                className="projects-btn-secondary"
                style={{ margin: '14px auto 0' }}
                onClick={() => setStatusFilter('Tous')}
              >
                Voir tous les projets actifs
              </button>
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
          )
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
        currentUser={user}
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
