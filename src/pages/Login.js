import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import PasswordField from '../components/PasswordField';
import { ErrorText } from '../components/ui';

function Login() {
  const { setUser } = useAuth();
  const { state } = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setUser((await api('POST', '/auth/login', { email, password })).user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="auth">
      <form className="auth-panel" onSubmit={handleSubmit}>
        <img src="/logo.png" alt="Social Fusion Hub" className="logo" />
        <h1>Hello again!</h1>
        <p className="muted">Log in to plan your next posts.</p>
        <ErrorText>{error}</ErrorText>
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
        <Link to="/forgot-password" className="align-right">Forgot password?</Link>
        <button type="submit" className="button" disabled={busy}>{busy ? 'Logging in...' : 'Log in'}</button>
        <p className="auth-foot">Don't have an account? <Link to="/signup" state={state}>Sign up</Link></p>
      </form>
    </main>
  );
}

export default Login;
