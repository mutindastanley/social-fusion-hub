import React from 'react';
import { Link } from 'react-router-dom';

function ForgotPassword() {
  return (
    <main className="auth">
      <div className="auth-panel">
        <img src="/logo.png" alt="Social Fusion Hub" className="logo" />
        <h1>Forgot password?</h1>
        <p className="muted">
          Password reset by email isn't available yet. It's coming before the app opens to the public.
        </p>
        <Link to="/login" className="button">Back to login</Link>
      </div>
    </main>
  );
}

export default ForgotPassword;
