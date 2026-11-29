// src/App.jsx
import { useState, useEffect, useCallback } from 'react';
import Home from './pages/Home';
import Login from './pages/Login';
import SetPassword from './pages/SetPassword';
import Register from './pages/Register';
import AdminSpace from './pages/spaces/AdminSpace';
import ManagerSpace from './pages/spaces/ManagerSpace';
import ClientSpace from './pages/spaces/ClientSpace';
import PartenaireSpace from './pages/spaces/PartenaireSpace';
import Clients from './pages/Clients';
import Icon from './components/Icon';
import './App.css';

// ── Helper to resolve the correct space view based on user role & profil ──────
function getSpaceForUser(user) {
  if (!user) return 'home';
  
  const role = (user.role || '').toUpperCase();
  const profil = (user.profil || '').toUpperCase();

  if (profil === 'ADMIN' || (role === 'ENTREPRISE' && profil === 'ADMIN')) {
    return 'admin_space';
  }
  if (profil === 'MANAGER' || (role === 'ENTREPRISE' && profil === 'MANAGER')) {
    return 'manager_space';
  }
  if (role === 'CLIENT') {
    return 'client_space';
  }
  if (role === 'PARTENAIRE') {
    return 'partenaire_space';
  }
  return 'home';
}

function getPathForView(view) {
  switch (view) {
    case 'admin_space': return '/admin';
    case 'admin_managers': return '/managers';
    case 'projects': return '/projets';
    case 'clients': return '/clients';
    case 'manager_space': return '/manager';
    case 'client_space': return '/client';
    case 'partenaire_space': return '/partenaire';
    case 'login': return '/login';
    case 'set_password': return '/set-password';
    case 'register': return '/register';
    case 'home':
    default: return '/';
  }
}

function getViewFromPath(path, user) {
  const cleanPath = path.toLowerCase().replace(/\/+$/, '') || '/';
  if (cleanPath === '/login') return 'login';
  if (cleanPath === '/set-password') return 'set_password';
  if (cleanPath === '/register') return 'register';
  if (cleanPath === '/admin' || cleanPath === '/projets' || cleanPath === '/projects') return 'admin_space';
  if (cleanPath === '/managers') return 'admin_managers';
  if (cleanPath === '/clients') return 'clients';
  if (cleanPath === '/manager') return 'manager_space';
  if (cleanPath === '/client') return 'client_space';
  if (cleanPath === '/partenaire') return 'partenaire_space';
  if (cleanPath === '/' || cleanPath === '') {
    if (user) return getSpaceForUser(user);
    return 'home';
  }
  return user ? getSpaceForUser(user) : 'home';
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const token = localStorage.getItem('token');
      const stored = localStorage.getItem('user');
      if (!token) return null;
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [view, setView] = useState(() => {
    let initialUser = null;
    try {
      const token = localStorage.getItem('token');
      const stored = localStorage.getItem('user');
      if (token && stored) initialUser = JSON.parse(stored);
    } catch {
      // ignore
    }
    return getViewFromPath(window.location.pathname, initialUser);
  });

  const navigateTo = useCallback((targetView) => {
    const path = getPathForView(targetView);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setView(targetView);
  }, []);

  // Synchronise avec les boutons suivant/précédent du navigateur
  useEffect(() => {
    const onPopState = () => {
      setView(getViewFromPath(window.location.pathname, currentUser));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [currentUser]);

  const handleLoginSuccess = (authData) => {
    const user = authData?.user || null;
    setCurrentUser(user);
    const targetSpace = getSpaceForUser(user);
    navigateTo(targetSpace);
  };

  const handleRegisterComplete = () => {
    navigateTo('home');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setCurrentUser(null);
    navigateTo('home');
  };

  const handleUserUpdated = (user) => {
    setCurrentUser(user);
    localStorage.setItem('user', JSON.stringify(user));
  };

  const renderView = () => {
    switch (view) {
      case 'home':
        return (
          <Home
            currentUser={currentUser}
            onLogin={() => navigateTo('login')}
            onRegister={() => navigateTo('register')}
            onGoToSpace={() => navigateTo(getSpaceForUser(currentUser))}
            onLogout={handleLogout}
          />
        );

      case 'login':
        return (
          <Login
            onLogin={(authData) => {
              handleLoginSuccess(authData);
            }}
            onHome={() => navigateTo('home')}
            onRegister={() => navigateTo('register')}
          />
        );

      case 'set_password':
        return <SetPassword onLogin={handleLoginSuccess} onHome={() => navigateTo('home')} />;

      case 'register':
        return (
          <Register
            onComplete={handleRegisterComplete}
            onLogin={() => navigateTo('login')}
            onHome={() => navigateTo('home')}
          />
        );

      case 'admin_space':
        return <AdminSpace user={currentUser} onLogout={handleLogout} onUserUpdated={handleUserUpdated} />;

      case 'admin_managers':
        return <AdminSpace user={currentUser} onLogout={handleLogout} onUserUpdated={handleUserUpdated} defaultTab="managers" />;

      case 'clients':
        return <AdminSpace user={currentUser} onLogout={handleLogout} onUserUpdated={handleUserUpdated} defaultTab="clients" />;

      case 'manager_space':
        return <ManagerSpace user={currentUser} onLogout={handleLogout} onUserUpdated={handleUserUpdated} />;

      case 'client_space':
        return <ClientSpace user={currentUser} onLogout={handleLogout} onUserUpdated={handleUserUpdated} />;

      case 'partenaire_space':
        return <PartenaireSpace user={currentUser} onLogout={handleLogout} onUserUpdated={handleUserUpdated} />;

      default:
        return (
          <Home
            currentUser={currentUser}
            onLogin={() => navigateTo('login')}
            onRegister={() => navigateTo('register')}
            onGoToSpace={() => navigateTo(getSpaceForUser(currentUser))}
            onLogout={handleLogout}
          />
        );
    }
  };

  return renderView();
}
