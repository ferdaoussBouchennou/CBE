import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import './DemandesPage.css';

const BESOIN_LABELS = {
  TRANSFORMATION_DIGITALE: 'Transformation Digitale & Cloud',
  AUDIT_SECURITE: 'Audit & Sécurité des Systèmes',
  APPLICATION: 'Développement Applicatif',
  ERP_INTEGRATION: 'Intégration ERP & Métier',
};

function statusMeta(statut) {
  const s = (statut || '').toUpperCase();
  if (s === 'ACCEPTEE') return { cls: 'acceptee', label: 'Acceptée' };
  if (s === 'REFUSEE') return { cls: 'refusee', label: 'Refusée' };
  return { cls: 'attente', label: 'En attente' };
}

export default function DemandesPage() {
  const [demandes, setDemandes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('toutes');
  const [updatingId, setUpdatingId] = useState(null);

  const fetchDemandes = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/demandes');
      setDemandes(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erreur chargement demandes:', err);
      setDemandes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDemandes();
  }, [fetchDemandes]);

  const filtered = useMemo(() => {
    if (filter === 'toutes') return demandes;
    return demandes.filter((d) => (d.statut || '').toUpperCase() === filter);
  }, [demandes, filter]);

  const pendingCount = demandes.filter((d) => (d.statut || '').toUpperCase() === 'EN_ATTENTE').length;

  const handleUpdateStatut = async (id, statut) => {
    try {
      setUpdatingId(id);
      const res = await api.patch(`/demandes/${id}/statut`, { statut });
      setDemandes((prev) => prev.map((d) => (d.id === id ? res.data : d)));
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de mettre à jour la demande.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="dem-page">
      <div className="dem-header">
        <div>
          <div className="dem-kicker">ESPACE ADMIN</div>
          <h1>Demandes clients</h1>
          <p>Les demandes d'accompagnement envoyées depuis l'espace client apparaissent ici.</p>
        </div>
      </div>

      <div className="dem-filters">
        <button type="button" className={filter === 'toutes' ? 'active' : ''} onClick={() => setFilter('toutes')}>
          Toutes ({demandes.length})
        </button>
        <button type="button" className={filter === 'EN_ATTENTE' ? 'active' : ''} onClick={() => setFilter('EN_ATTENTE')}>
          En attente ({pendingCount})
        </button>
        <button type="button" className={filter === 'ACCEPTEE' ? 'active' : ''} onClick={() => setFilter('ACCEPTEE')}>
          Acceptées
        </button>
        <button type="button" className={filter === 'REFUSEE' ? 'active' : ''} onClick={() => setFilter('REFUSEE')}>
          Refusées
        </button>
      </div>

      {loading ? (
        <div className="dem-empty">Chargement des demandes...</div>
      ) : filtered.length === 0 ? (
        <div className="dem-empty">
          <Icon name="send" size={28} />
          <h3>Aucune demande</h3>
          <p>Dès qu'un client transmet une demande, elle sera listée ici.</p>
        </div>
      ) : (
        <div className="dem-list">
          {filtered.map((d) => {
            const st = statusMeta(d.statut);
            const isPending = (d.statut || '').toUpperCase() === 'EN_ATTENTE';
            return (
              <article key={d.id} className="dem-card">
                <div className="dem-card-main">
                  <div className="dem-card-top">
                    <h3>{d.titre}</h3>
                    <span className={`dem-status ${st.cls}`}>{st.label}</span>
                  </div>
                  <p className="dem-besoin">{BESOIN_LABELS[d.besoin] || d.besoin || 'Accompagnement'}</p>
                  {d.description && <p className="dem-desc">{d.description}</p>}
                  <div className="dem-meta">
                    <span>{d.clientNom || 'Client'}</span>
                    {d.clientEntreprise && <span>· {d.clientEntreprise}</span>}
                    {d.clientEmail && <span>· {d.clientEmail}</span>}
                    {d.createdAt && (
                      <span>· {new Date(d.createdAt).toLocaleDateString('fr-FR')}</span>
                    )}
                    {d.echeanceSouhaitee && <span>· Échéance {d.echeanceSouhaitee}</span>}
                  </div>
                </div>
                {isPending && (
                  <div className="dem-actions">
                    <button
                      type="button"
                      className="dem-btn-accept"
                      disabled={updatingId === d.id}
                      onClick={() => handleUpdateStatut(d.id, 'ACCEPTEE')}
                    >
                      Accepter
                    </button>
                    <button
                      type="button"
                      className="dem-btn-refuse"
                      disabled={updatingId === d.id}
                      onClick={() => handleUpdateStatut(d.id, 'REFUSEE')}
                    >
                      Refuser
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
