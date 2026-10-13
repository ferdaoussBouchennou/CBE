// src/pages/spaces/AdminSpace.jsx
import React from 'react';
import Clients from '../Clients';

export default function AdminSpace({ user, onLogout }) {
  return <Clients user={user} onLogout={onLogout} />;
}
