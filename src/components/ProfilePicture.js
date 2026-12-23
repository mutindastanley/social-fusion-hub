import React, { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import Icon from './Icon';
import { ErrorText } from './ui';

const MAX_FILE_MB = 10; // keep in sync with server/picture.js

function ProfilePicture() {
  const { user, setUser } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (method, body) => {
    setBusy(true);
    setError('');
    try {
      const { picture } = (await api(method, '/me/picture', body)).user;
      setUser((current) => current && { ...current, picture });
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const choose = (event) => {
    const [file] = event.target.files;
    // Lets the same file be chosen again
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`Pictures can be up to ${MAX_FILE_MB} MB`);
      return;
    }
    const form = new FormData();
    form.append('picture', file);
    save('PUT', form);
  };

  return (
    <div className="stack">
      <div className="picture-row">
        {user.picture
          ? <img src={user.picture} alt="Your profile" className="avatar" />
          : <span className="avatar" aria-hidden="true">{Array.from(user.businessName)[0].toUpperCase()}</span>}
        <div className="field">
          <div className="actions">
            <input
              id="picture"
              type="file"
              className="visually-hidden"
              accept="image/jpeg,image/png,image/webp"
              onChange={choose}
              disabled={busy}
              aria-describedby="picture-hint"
            />
            <label htmlFor="picture" className="button button-quiet">
              <Icon name="image" />
              {busy ? 'Saving...' : `${user.picture ? 'Change' : 'Upload'} profile picture`}
            </label>
            {user.picture && (
              <button type="button" className="link" onClick={() => save('DELETE')} disabled={busy}>
                <Icon name="trash" />Remove picture
              </button>
            )}
          </div>
          <small id="picture-hint" className="muted">JPG, PNG or WebP, up to {MAX_FILE_MB} MB. Saved straight away.</small>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export default ProfilePicture;
