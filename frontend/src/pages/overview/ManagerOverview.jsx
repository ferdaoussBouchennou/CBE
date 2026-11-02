// src/pages/overview/ManagerOverview.jsx
import Navbar from '../../components/Navbar';
import './ManagerOverview.css';

export default function ManagerOverview({ user, onLogout }) {
  return (
    <div className="overview-page-container">
      {/* ── Topbar unifiée ── */}
      <Navbar currentTitle="Vue d'ensemble" user={user} onLogout={onLogout} />

      {/* ── Page vide blanche pour développement libre ── */}
      <main className="overview-blank-canvas">
        {/* Espace prêt à être développé par l'utilisateur */}
      </main>
    </div>
  );
}
