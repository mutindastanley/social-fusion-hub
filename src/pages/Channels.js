import React from 'react';
import { Link } from 'react-router-dom';
import channels from '../channels';

function Channels() {
  return (
    <>
      <header className="page-head"><h1>Channels</h1></header>
      <p className="muted">
        You can plan posts for Facebook Pages and Instagram now. Connecting your accounts comes next.
      </p>
      <ul className="stack plain">
        {channels.map(({ id, name, available }) => (
          <li key={id} className="card channel-row">
            <span className={`tag channel-${id}`}>{name}</span>
            <span className="muted">{available ? 'Planning only' : 'Coming soon'}</span>
          </li>
        ))}
      </ul>
      <Link to="/profile">Back to profile</Link>
    </>
  );
}

export default Channels;
