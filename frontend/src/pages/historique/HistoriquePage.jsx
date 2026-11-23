import { useEffect, useMemo, useState } from 'react';
import Navbar from '../../components/Navbar';
import api from '../../api/axios';
import { Pagination } from '../../components/ui';
import '../projects/projects.css';
import '../partners/partners.css';

export default function HistoriquePage({ user, onLogout }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  useEffect(() => {
    api.get('/historique')
      .then((res) => setRows(Array.isArray(res.data) ? res.data : []))
      .catch((err) => setError(err.response?.data?.error || 'Impossible de charger le journal.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.resume, r.utilisateurNom, r.utilisateurEmail, r.action, r.projetNom, r.details]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [rows, search]);

  return (
    <div className="projects-page-container">
      <Navbar currentTitle="Journal d'audit" user={user} onLogout={onLogout} />
      <main className="projects-main-content">
        <div className="projects-header-section">
          <div className="projects-header-titles">
            <h1>Journal d'audit</h1>
            <p>Qui a fait quoi sur la plateforme : créations, modifications, connexions et décisions.</p>
          </div>
        </div>

        <div className="projects-toolbar">
          <div className="projects-search-box">
            <input
              type="text"
              placeholder="Rechercher un utilisateur, une action, un projet..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading && <p>Chargement du journal...</p>}
        {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
        {!loading && !error && filtered.length === 0 && (
          <div className="projects-empty-state">
            <h3>Aucune action enregistrée</h3>
            <p>Dès qu’un utilisateur crée un compte, un projet, une réunion ou se connecte, l’action apparaîtra ici.</p>
          </div>
        )}
        {filtered.length > 0 && (
          <div className="part-table-card">
            <table className="part-data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Utilisateur</th>
                  <th>Rôle</th>
                  <th>Action réalisée</th>
                  <th>Projet</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((r) => (
                  <tr key={r.id}>
                    <td>{r.createdAt ? new Date(r.createdAt).toLocaleString('fr-FR') : '—'}</td>
                    <td>
                      <div className="part-contact-cell">
                        <span className="part-contact-name">{r.utilisateurNom || 'Utilisateur inconnu'}</span>
                        <span className="part-contact-sub">{r.utilisateurEmail || ''}</span>
                      </div>
                    </td>
                    <td>{r.utilisateurRoleLabel || '—'}</td>
                    <td>{r.resume || r.action}</td>
                    <td>{r.projetNom || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filtered.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(filtered.length / pageSize)}
            onPageChange={setCurrentPage}
            totalItems={filtered.length}
            pageSize={pageSize}
            label="actions enregistrées"
          />
        )}
      </main>
    </div>
  );
}
