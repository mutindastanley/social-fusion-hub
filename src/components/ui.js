import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import allChannels, { availableChannels } from '../channels';
import { statusOf, toZone } from '../posts';
import { themeOf } from '../themes';
import Icon from './Icon';

const statusIcons = { draft: 'edit', planned: 'clock', publishing: 'send', published: 'check', failed: 'alert' };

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

export function Message({ children, ...rest }) {
  return <p className="notice" {...rest}><Icon name="info" /><span>{children}</span></p>;
}

// Warns about channels that can't receive posts: the ones given, or all of them
export function Notice({ ids }) {
  const { info, error } = useChannels();
  if (error) {
    return <Message>We couldn't check your channels, so your posts may not be sent. Reload the page to check again.</Message>;
  }
  if (!info) return null;
  const works = (id) => info.connected.some((item) => item.id === id && !item.needsReconnect);
  const missing = availableChannels.filter(({ id }) => (!ids || ids.includes(id)) && !works(id));
  const offline = !info.canReachMedia && (!ids || ids.includes('instagram'));
  return (
    <>
      {missing.length > 0 && (
        <Message>
          <strong>Not connected: {missing.map(({ name }) => name).join(' and ')}.</strong> You can plan posts, but they
          won't be sent there until you connect. <Link to="/channels">Open channels</Link>
        </Message>
      )}
      {offline && <Message>Instagram posts can only be sent once the app is online.</Message>}
    </>
  );
}

export function ErrorText({ children }) {
  return children ? <p className="error" role="alert"><Icon name="alert" /><span>{children}</span></p> : null;
}

export function Empty({ icon, children }) {
  return (
    <div className="card empty">
      <span className="empty-icon"><Icon name={icon} /></span>
      {children}
    </div>
  );
}

export function StatusTag({ post }) {
  const { id, label } = statusOf(post);
  return <span className={`status status-${id}`}><Icon name={statusIcons[id]} />{label}</span>;
}

export function ChannelTags({ ids }) {
  if (!ids.length) return <span className="muted">No channel yet</span>;
  return allChannels.filter(({ id }) => ids.includes(id)).map(({ id, name }) => (
    <span key={id} className={`tag channel-${id}`}><Icon name={id} />{name}</span>
  ));
}

export function PostCard({ post, showDate = true }) {
  const { user } = useAuth();
  const time = post.scheduledAt
    && toZone(post.scheduledAt, user.timezone).format(showDate ? 'ddd D MMM, HH:mm' : 'HH:mm');
  const [first] = post.media;
  return (
    <Link to={`/posts/${post.id}`} className="card post-card">
      {first && first.type === 'image' && <img src={first.url} alt="" className="thumb" />}
      {first && first.type === 'video' && <span className="thumb thumb-video"><Icon name="video" />Video</span>}
      <span className="post-body">
        <span className="post-meta">
          <span>{time || 'No date yet'}</span>
          <StatusTag post={post} />
        </span>
        <span className="post-caption">{post.caption || 'No caption yet'}</span>
        <span className="tags"><ChannelTags ids={post.channels} /></span>
      </span>
    </Link>
  );
}

// The bright style groups posts by channel, so a post for two channels shows in both columns
export function PostList({ posts, showDate }) {
  const { user } = useAuth();
  const cards = (list) => list.map((post) => <PostCard key={post.id} post={post} showDate={showDate} />);
  if (themeOf(user.theme).id !== 'bright') return <div className="post-list">{cards(posts)}</div>;

  const columns = [
    ...allChannels.map(({ id, name }) => ({ id, name, list: posts.filter(({ channels }) => channels.includes(id)) })),
    { id: 'none', name: 'No channel yet', list: posts.filter(({ channels }) => !channels.length) },
  ].filter(({ list }) => list.length);
  return (
    <div className="board">
      {columns.map(({ id, name, list }) => (
        <section key={id} className={`board-column channel-${id}`} aria-label={name}>
          <strong className="with-icon"><Icon name={id === 'none' ? 'edit' : id} />{name}</strong>
          {cards(list)}
        </section>
      ))}
    </div>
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
        <button type="button" className="button button-quiet" onClick={load}><Icon name="refresh" />Try again</button>
      </div>
    );
  }
  if (!posts) return <p className="muted" role="status">Loading posts...</p>;
  return children(posts);
}
