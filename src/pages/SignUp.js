import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import moment from 'moment-timezone';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import Logo from '../components/Logo';
import PasswordField from '../components/PasswordField';
import { ErrorText } from '../components/ui';

function SignUp() {
  const { setUser } = useAuth();
  const { state } = useLocation();
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const timezone = moment.tz.guess();
      setUser((await api('POST', '/auth/register', { businessName, email, password, timezone })).user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="auth">
      <form className="auth-panel" onSubmit={handleSubmit}>
        <Logo />
        <h1>Create your account</h1>
        <p className="muted">For businesses. Student accounts are coming later.</p>
        <ErrorText>{error}</ErrorText>
        <div className="field">
          <label htmlFor="businessName">Business name</label>
          <input
            id="businessName"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            autoComplete="organization"
            required
          />
        </div>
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
        <PasswordField
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint="At least 8 characters"
        />
        <button type="submit" className="button" disabled={busy}>{busy ? 'Creating...' : 'Create account'}</button>
        <p className="auth-foot">Already have an account? <Link to="/login" state={state}>Log in</Link></p>
      </form>
    </main>
  );
}

export default SignUp;
