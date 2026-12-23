import React from 'react';
import { Link } from 'react-router-dom';

function Welcome() {
  return (
    <main className="auth">
      <div className="auth-panel">
        <img src="/logo.png" alt="Social Fusion Hub" className="logo" />
        <h1>Plan your social posts in <span className="accent">one place</span></h1>
        <p className="muted">Create posts for your business and see the whole month on one calendar.</p>
        <Link to="/signup" className="button">Get started</Link>
        <p className="auth-foot">Already have an account? <Link to="/login">Log in</Link></p>
      </div>
    </main>
  );
}

export default Welcome;
