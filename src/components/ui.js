import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import allChannels from '../channels';
import { statusOf, toZone } from '../posts';

export function Notice() {
  return (
    <p className="notice">
      <strong>Publishing isn't connected yet.</strong> Posts are saved to your calendar, but they won't be sent to
      Facebook or Instagram.
    </p>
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
