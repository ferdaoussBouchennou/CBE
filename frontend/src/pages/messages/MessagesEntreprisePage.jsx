// src/pages/messages/MessagesEntreprisePage.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../api/axios';
import Icon from '../../components/Icon';
import MessagesVoletPanel from './MessagesVoletPanel';
import './MessagesEntreprisePage.css';

function fmtRelative(dt) {
  if (!dt) return '';
  const d = new Date(dt);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('fr-FR', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function isProjetCloture(statut) {
  const s = (statut || '').toUpperCase();
  return s === 'CLOTURE' || s === 'TERMINE' || s === 'ARCHIVE';
}

function isVoletFerme(statut) {
  const s = (statut || '').toUpperCase();
  return s === 'FERME' || s === 'CLOTURE' || s === 'ARCHIVE' || s === 'CLOSED';
}

/**
 * Messagerie côté entreprise : liste des conversations (un fil par volet) à gauche,
 * fil de discussion à droite. L'Admin voit tous les projets, le Manager uniquement
 * ceux qui lui sont assignés (contrôle aussi appliqué côté backend).
 */
export default function MessagesEntreprisePage({ user }) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedVoletId, setSelectedVoletId] = useState(null);
  const [search, setSearch] = useState('');

  const isAdmin = (user?.profil || '').toUpperCase() === 'ADMIN';

  // Le volet sélectionné est lu via une ref : `fetchConversations` reste stable
  // (pas de nouvelle identité à chaque sélection), ce qui évite tout rechargement
  // en boucle lorsqu'elle est passée à `onChanged` par le panneau.
  const selectedVoletIdRef = useRef(selectedVoletId);
  useEffect(() => {
    selectedVoletIdRef.current = selectedVoletId;
  }, [selectedVoletId]);

  const fetchConversations = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError('');
      const res = await api.get('/messages/entreprise/conversations');
      const list = Array.isArray(res.data) ? res.data : [];
      setConversations(list);
      if (!selectedVoletIdRef.current && list.length > 0) {
        setSelectedVoletId(list[0].voletId);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible de charger les conversations.');
      setConversations([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const poll = () => { if (document.visibilityState === 'visible') fetchConversations(true); };
    const timer = window.setInterval(poll, 15000);
    document.addEventListener('visibilitychange', poll);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [fetchConversations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      (c.projetNom || '').toLowerCase().includes(q) ||
      (c.projetCode || '').toLowerCase().includes(q) ||
      (c.interlocuteurNom || '').toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const selected = conversations.find((c) => c.voletId === selectedVoletId) || null;

  return (
    <div className="msg-page">
      <div className="msg-page-header">
        <div>
          <div className="msg-page-kicker">COLLABORATION</div>
          <h1>Messages</h1>
          <p>Échangez avec les clients et les partenaires, fil par étape de projet.</p>
        </div>
      </div>

      {error && <div className="msg-page-error">{error}</div>}

      <div className="msg-layout">
        {/* Zone gauche : liste des conversations */}
        <aside className="msg-conv-list">
          <div className="msg-conv-search">
            <Icon name="search" size={15} />
            <input
              type="text"
              placeholder="Rechercher un projet ou un interlocuteur…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {loading ? (
            <div className="msg-conv-empty">Chargement…</div>
          ) : filtered.length === 0 ? (
            <div className="msg-conv-empty">Aucune conversation.</div>
          ) : (
            filtered.map((c) => (
              <button
                type="button"
                key={c.voletId}
                className={`msg-conv-item ${c.voletId === selectedVoletId ? 'active' : ''}`}
                onClick={() => setSelectedVoletId(c.voletId)}
              >
                <div className="msg-conv-top">
                  <span className="msg-conv-title">
                    {c.projetCode ? `[${c.projetCode}] ` : ''}{c.projetNom}
                  </span>
                  {c.nonLus > 0 && <span className="msg-conv-badge">{c.nonLus}</span>}
                </div>
                <div className="msg-conv-sub">
                  <span className="msg-conv-volet">
                    {c.voletType === 'PARTENAIRE' ? 'Partenaire' : 'Client'}
                  </span>
                  <span>· {c.interlocuteurNom || 'Interlocuteur'}</span>
                </div>
                {c.dernierMessage && (
                  <div className="msg-conv-last">
                    <span>{c.dernierMessage}</span>
                    <span className="msg-conv-date">{fmtRelative(c.dernierMessageAt)}</span>
                  </div>
                )}
              </button>
            ))
          )}
        </aside>

        {/* Zone droite : fil de discussion */}
        <section className="msg-detail">
          {selected ? (
            <>
              <div className="msg-detail-head">
                <div>
                  <h2>
                    {selected.projetCode ? `[${selected.projetCode}] ` : ''}{selected.projetNom}
                  </h2>
                  <p>
                    {selected.voletType === 'PARTENAIRE' ? 'Volet partenaire' : 'Volet client'}
                    {' · '}{selected.interlocuteurNom || 'Interlocuteur'}
                  </p>
                </div>
                <span className="msg-detail-status">
                  {isProjetCloture(selected.projetStatut) ? 'Projet clôturé' : 'Projet actif'}
                </span>
              </div>

              <MessagesVoletPanel
                projetId={selected.projetId}
                voletId={selected.voletId}
                currentUserId={user?.id}
                isClosed={isProjetCloture(selected.projetStatut) || isVoletFerme(selected.voletStatut)}
                isAdmin={isAdmin}
                title={`Fil avec ${selected.interlocuteurNom || "l'interlocuteur"}`}
                subtitle={selected.voletType === 'PARTENAIRE' ? 'Volet partenaire' : 'Volet client'}
                onChanged={fetchConversations}
              />
            </>
          ) : (
            <div className="msg-detail-empty">
              <Icon name="message" size={30} />
              <p>Sélectionnez une conversation à gauche.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
