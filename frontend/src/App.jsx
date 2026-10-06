// src/App.jsx
import { useState, useEffect } from 'react';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Icon from './components/Icon';
import './App.css';

// ── Action Toast ──────────────────────────────────────────────────────────────

function ActionToast({ message, onClose }) {
  return (
    <div className="action-toast" role="status">
      <span><Icon name="check" size={17} /></span>
      <div>
        <strong>Notification</strong>
        <small>{message}</small>
      </div>
      <button onClick={onClose} aria-label="Fermer">
        <Icon name="close" size={15} />
      </button>
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [view, setView] = useState('home');  // 'home' | 'login' | 'register' | 'app'
  const [toast, setToast] = useState('');
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  // Listen for demo-action events dispatched by child components
  useEffect(() => {
    const handler = (event) => {
      setToast(event.detail);
      window.setTimeout(() => setToast(''), 3500);
    };
    window.addEventListener('cbe-demo-action', handler);
    return () => window.removeEventListener('cbe-demo-action', handler);
  }, []);

  const handleLoginSuccess = (authData) => {
    setCurrentUser(authData?.user || null);
    setToast(`Connecté en tant que ${authData?.user?.prenom || ''} ${authData?.user?.nom || ''}`);
  };

  const handleRegisterComplete = () => {
    setView('home');
    setToast('Inscription complétée avec succès !');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setCurrentUser(null);
    setView('home');
    setToast('Déconnexion effectuée');
  };

  const renderView = () => {
    switch (view) {
      case 'home':
        return (
          <Home
            currentUser={currentUser}
            onLogin={() => setView('login')}
            onRegister={() => setView('register')}
            onLogout={handleLogout}
          />
        );

      case 'login':
        return (
          <Login
            onLogin={(authData) => {
              handleLoginSuccess(authData);
              setView('home');
            }}
            onHome={() => setView('home')}
            onRegister={() => setView('register')}
          />
        );

      case 'register':
        return (
          <Register
            onComplete={handleRegisterComplete}
            onLogin={() => setView('login')}
            onHome={() => setView('home')}
          />
        );

      default:
        return null;
    }
  };

  return (
    <>
      {renderView()}
      {toast && <ActionToast message={toast} onClose={() => setToast('')} />}
    </>
  );
}
