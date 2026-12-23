import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, onSignedOut } from './api';
import Icon from './components/Icon';
import { applyTheme } from './themes';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setUser((await api('GET', '/me')).user);
    } catch (err) {
      setUser(null);
      if (err.status !== 401) setError(err.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    onSignedOut(() => setUser(null));
    load();
  }, [load]);

  useLayoutEffect(() => {
    if (user) applyTheme(user.theme);
  }, [user]);

  const value = useMemo(() => ({
    user,
    setUser,
    signOut: async () => {
      await api('POST', '/auth/logout');
      setUser(null);
    },
  }), [user]);

  if (loading) return <p className="page-state" role="status">Loading...</p>;
  if (error) {
    return (
      <div className="page-state" role="alert">
        <p>{error}</p>
        <button type="button" className="button" onClick={load}><Icon name="refresh" />Try again</button>
      </div>
    );
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// App pages: logged-out visitors go to login, then come back to the page they wanted
export function RequireAuth({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  return children;
}

// Welcome, login and sign-up: logged-in visitors skip straight to the app
export function GuestOnly({ children }) {
  const { user } = useAuth();
  const { state } = useLocation();
  if (user) return <Navigate to={(state && state.from) || '/home'} replace />;
  return children;
}
