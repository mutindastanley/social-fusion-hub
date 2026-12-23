import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import moment from 'moment-timezone';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import Icon from '../components/Icon';
import ProfilePicture from '../components/ProfilePicture';
import ThemePicker from '../components/ThemePicker';
import { ErrorText } from '../components/ui';

const BIO_MAX = 160; // keep in sync with server/models.js
const zones =moment.tz.names();

function Profile() {
  const { user, setUser, signOut } = useAuth();
  const [form, setForm] = useState({
    businessName: user.businessName,
    contactEmail: user.contactEmail,
    bio: user.bio || '',
    timezone: user.timezone,
  });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const change = (event) => {
    setSaved(false);
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setUser((await api('PATCH', '/me', form)).user);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const handleSignOut = async () => {
    setError('');
    try {
      await signOut();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <header className="page-head"><h1>Profile</h1></header>
      <form className="card form" onSubmit={handleSubmit}>
        <p className="muted">Logged in as {user.email}</p>
        <ProfilePicture />
        <ErrorText>{error}</ErrorText>
        <div className="field">
          <label htmlFor="businessName">Business name</label>
          <input id="businessName" name="businessName" value={form.businessName} onChange={change} required />
        </div>
        <div className="field">
          <label htmlFor="bio">Bio</label>
          <textarea
            id="bio"
            name="bio"
            rows="3"
            maxLength={BIO_MAX}
            value={form.bio}
            onChange={change}
            aria-describedby="bio-hint"
          />
          <small id="bio-hint" className="muted">
            Say what your business does. {form.bio.length} of {BIO_MAX} characters used.
          </small>
        </div>
        <div className="field">
          <label htmlFor="contactEmail">Contact email</label>
          <input id="contactEmail" name="contactEmail" type="email" value={form.contactEmail} onChange={change} />
        </div>
        <div className="field">
          <label htmlFor="timezone">Time zone</label>
          <select id="timezone" name="timezone" value={form.timezone} onChange={change}>
            {zones.map((zone) => <option key={zone}>{zone}</option>)}
          </select>
        </div>
        <div className="actions">
          <button type="submit" className="button" disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</button>
          {saved && <span className="success with-icon" role="status"><Icon name="check" />Saved</span>}
        </div>
      </form>
      <ThemePicker />
      <Link to="/channels" className="card channel-row">
        <span className="with-icon"><Icon name="link" />Channels</span>
        <span className="muted with-icon">View<Icon name="right" /></span>
      </Link>
      <button type="button" className="button button-quiet" onClick={handleSignOut}><Icon name="sign-out" />Sign out</button>
    </>
  );
}

export default Profile;
