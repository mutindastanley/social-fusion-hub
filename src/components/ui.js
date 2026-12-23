import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import allChannels, { availableChannels } from '../channels';
import { statusOf, toZone } from '../posts';

export function useChannels() {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setError('');
    try {
      setInfo(await api('GET', '/channels'));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);
  return { info, error, reload };
}

// Warns about channels that can't receive posts: the ones given, or all of them
export function Notice({ ids }) {
  const { info, error } = useChannels();
  if (error) {
    return <p className="notice">We couldn't check your channels, so your posts may not be sent. Reload the page to check again.</p>;
  }
  if (!info) return null;
  const works = (id) => info.connected.some((item) => item.id === id && !item.needsReconnect);
  const missing = availableChannels.filter(({ id }) => (!ids || ids.includes(id)) && !works(id));
  const offline = !info.canReachMedia && (!ids || ids.includes('instagram'));
  return (
    <>
      {missing.length > 0 && (
        <p className="notice">
          <strong>Not connected: {missing.map(({ name }) => name).join(' and ')}.</strong> You can plan posts, but they
          won't be sent there until you connect. <Link to="/channels">Open channels</Link>
        </p>
      )}
      {offline && <p className="notice">Instagram posts can only be sent once the app is online.</p>}
    </>
  );
}

export function ErrorText({ children }) {
  return children ? <p className="error" role="alert">{children}</p> : null;
}

export function ChannelTags({ ids }) {
  if (!ids.length) return <span className="muted">No channel yet</span>;
  return allChannels.filter(({ id }) => ids.includes(id)).map(({ id, name }) => (
    <span key={id} className={`tag channel-${id}`}>{name}</span>
  ));
}

export function PostCard({ post, showDate = true }) {
  const { user } = useAuth();
  const status = statusOf(post);
  const time = post.scheduledAt
    && toZone(post.scheduledAt, user.timezone).format(showDate ? 'ddd D MMM, HH:mm' : 'HH:mm');
  const [first] = post.media;
  return (
    <Link to={`/posts/${post.id}`} className="card post-card">
      {first && first.type === 'image' && <img src={first.url} alt="" className="thumb" />}
      {first && first.type === 'video' && <span className="thumb thumb-video">Video</span>}
      <span className="post-body">
        <span className="post-meta">
          <span>{time || 'No date yet'}</span>
          <span className={`status status-${status.id}`}>{status.label}</span>
        </span>
        <span className="post-caption">{post.caption || 'No caption yet'}</span>
        <span className="tags"><ChannelTags ids={post.channels} /></span>
      </span>
    </Link>
  );
}

// Loads the business's posts and draws the page once they arrive
export function WithPosts({ children }) {
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setPosts((await api('GET', '/posts')).posts);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error) {
    return (
      <div className="card empty">
        <ErrorText>{error}</ErrorText>
        <button type="button" className="button button-quiet" onClick={load}>Try again</button>
      </div>
    );
  }
  if (!posts) return <p className="muted" role="status">Loading posts...</p>;
  return children(posts);
}
