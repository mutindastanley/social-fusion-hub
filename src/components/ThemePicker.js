import React, { useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import themes, { themeOf } from '../themes';
import { ErrorText } from './ui';

function ThemePicker() {
  const { user, setUser } = useAuth();
  const [error, setError] = useState('');
  const saved = useRef(''); // the style the account has while choices are being saved
  const saving = useRef(0);
  // Saves run one after another, so quick changes can't finish in the wrong order
  const queue = useRef(Promise.resolve());

  const show = (theme) => setUser((current) => current && { ...current, theme });

  // The new look shows at once, and goes back if it can't be saved
  const choose = (theme) => {
    if (!saving.current) saved.current = themeOf(user.theme).id;
    saving.current += 1;
    setError('');
    show(theme);
    queue.current = queue.current.then(async () => {
      try {
        await api('PATCH', '/me', { theme });
        saved.current = theme;
      } catch (err) {
        // A later choice is still waiting to be saved, so that one decides
        if (saving.current === 1) {
          show(saved.current);
          setError(err.message);
        }
      }
      saving.current -= 1;
    });
  };

  return (
    <fieldset className="card">
      <legend className="visually-hidden">Style</legend>
      <h2 aria-hidden="true">Style</h2>
      <p className="muted">Choose how Velquista looks for your account. Changes are saved straight away.</p>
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
