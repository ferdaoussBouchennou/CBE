import Navbar from '../../components/Navbar';
import './ManagerOverview.css';

export default function ManagerOverview({ user, onLogout }) {
  return (
    <div className="overview-page-container">
      <Navbar currentTitle="Vue d'ensemble" user={user} onLogout={onLogout} />
      <main className="overview-blank-canvas" />
    </div>
  );
}
