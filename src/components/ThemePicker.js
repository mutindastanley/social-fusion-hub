import React, { useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import themes, { themeOf } from '../themes';
import { ErrorText } from './ui';

function ThemePicker() {
  const { user, setUser } = useAuth();
  const [error, setError] = useState('');
  const saved = useRef(themeOf(user.theme).id);
  const latest = useRef(saved.current);
  // Saves run one after another, so quick changes can't finish in the wrong order
  const queue = useRef(Promise.resolve());

  const show = (theme) => setUser((current) => current && { ...current, theme });

  // The new look shows at once, and goes back if it can't be saved
  const choose = (theme) => {
    latest.current = theme;
    setError('');
    show(theme);
    queue.current = queue.current.then(async () => {
      try {
        await api('PATCH', '/me', { theme });
        saved.current = theme;
      } catch (err) {
        if (latest.current !== theme) return;
        latest.current = saved.current;
        show(saved.current);
        setError(err.message);
      }
    });
  };

  return (
    <fieldset className="card">
      <legend className="visually-hidden">Style</legend>
      <h2 aria-hidden="true">Style</h2>
      <p className="muted">Choose how Vocadra looks for your account. Changes are saved straight away.</p>
      <div className="theme-options">
        {themes.map(({ id, name, text }) => (
          <label key={id} className="theme-option">
            <span className={`theme-preview preview-${id}`} aria-hidden="true"><i /><i /><i /><i /></span>
            <span className="theme-name">
              <input
                type="radio"
                name="theme"
                value={id}
                checked={themeOf(user.theme).id === id}
                onChange={() => choose(id)}
                aria-label={name}
                aria-describedby={`theme-${id}`}
              />
              {name}
            </span>
            <small id={`theme-${id}`} className="muted">{text}</small>
          </label>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </fieldset>
  );
}

export default ThemePicker;
