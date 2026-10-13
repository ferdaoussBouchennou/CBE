// src/pages/spaces/AdminSpace.jsx
import PartnersPage from '../partners/PartnersPage';

export default function AdminSpace({ user, onLogout }) {
  return <PartnersPage user={user} onLogout={onLogout} />;
}
