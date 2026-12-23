import React, { useState } from 'react';

function PasswordField({ value, onChange, autoComplete, hint }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor="password">Password</label>
      <div className="input-group">
        <input
          id="password"
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          aria-describedby={hint ? 'password-hint' : undefined}
          required
        />
        <button
          type="button"
          className="link"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      {hint && <small id="password-hint" className="muted">{hint}</small>}
    </div>
  );
}

export default PasswordField;
