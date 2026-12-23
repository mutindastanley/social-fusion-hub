import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import channels from '../channels';
import Icon from '../components/Icon';
import { ErrorText, Message, useChannels } from '../components/ui';

const results = {
  connected: { text: 'Connected. Your planned posts will be sent at their time.' },
  choose: { text: 'Choose the Page you want to post to.' },
  denied: { error: 'The connection was cancelled, so nothing was connected.' },
  'no-pages': { error: 'No Facebook Page was found. You need a Page that you can create posts for, and you need to tick it during the Facebook login.' },
  failed: { error: 'Facebook could not be connected. Please try again.' },
};

function Channels() {
  const [params, setParams] = useSearchParams();
  const { info, error: loadError, reload } = useChannels();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const result = results[params.get('result')] || {};

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const connect = () => run(async () => {
    window.location.assign((await api('POST', '/channels/meta/start')).url);
  });

  const choose = (id) => run(async () => {
    await api('POST', '/channels/meta/page', { id });
    setParams({ result: 'connected' }, { replace: true });
    await reload();
  });

  const disconnect = (id, name) => {
    if (!window.confirm(`Disconnect ${name}? Planned posts won't be sent there.`)) return;
    run(async () => {
      await api('DELETE', `/channels/${id}`);
      setParams({}, { replace: true });
      await reload();
    });
  };

  const connected = (id) => info && info.connected.find((item) => item.id === id);
  const statusOf = (id, available) => {
    if (!available) return 'Coming soon';
    const item = connected(id);
    if (!item) return 'Not connected';
    return item.needsReconnect ? 'Connect again' : item.name;
  };

  return (
    <>
      <header className="page-head"><h1>Channels</h1></header>
      <ErrorText>{error || loadError || result.error}</ErrorText>
      {!error && result.text && <Message role="status">{result.text}</Message>}
      {!info && !loadError && <p className="muted" role="status">Loading channels...</p>}

      {info && info.pages.length > 0 && (
        <section className="card stack">
          <h2>Which Page do you want to use?</h2>
          {info.pages.map(({ id, name, instagram }) => (
            <div key={id} className="channel-row">
              <span>
                <strong>{name}</strong><br />
                <small className="muted">{instagram ? `Instagram: ${instagram}` : 'No linked Instagram account'}</small>
              </span>
              <button type="button" className="button button-quiet" disabled={busy} onClick={() => choose(id)}>
                Use this Page
              </button>
            </div>
          ))}
        </section>
      )}

      {info && (
        <>
          <ul className="stack plain">
            {channels.map(({ id, name, available }) => (
              <li key={id} className="card channel-row">
                <span className={`tag channel-${id}`}><Icon name={id} />{name}</span>
                <span className="channel-state">
                  <span className={connected(id) && connected(id).needsReconnect ? 'danger' : 'muted'}>
                    {statusOf(id, available)}
                  </span>
                  {connected(id) && (
                    <button type="button" className="link" disabled={busy} onClick={() => disconnect(id, name)}>
                      Disconnect
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {info.available ? (
            <div className="stack">
              <button type="button" className="button" disabled={busy} onClick={connect}>
                <Icon name={info.connected.length ? 'refresh' : 'facebook'} />
                {info.connected.length ? 'Connect again or change Page' : 'Connect with Facebook'}
              </button>
              <small className="muted">
                Instagram connects through the Facebook Page it is linked to. It must be a professional account.
              </small>
            </div>
          ) : (
            <Message>Connecting accounts isn't set up on this server yet.</Message>
          )}
          {connected('instagram') && !info.canReachMedia && (
            <Message>Instagram posts can only be sent once the app is online.</Message>
          )}
        </>
      )}
      <Link to="/profile" className="with-icon"><Icon name="left" />Back to profile</Link>
    </>
  );
}

export default Channels;
