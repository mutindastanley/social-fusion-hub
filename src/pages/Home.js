import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import Icon from '../components/Icon';
import { Empty, Notice, PostCard, WithPosts } from '../components/ui';
import { statusOf, today, toZone, upcoming } from '../posts';

function Home() {
  const { user } = useAuth();
  const weekEnd = today(user.timezone).add(7, 'days');

  return (
    <>
      <header className="page-head">
        <div>
          <p className="muted">Welcome back</p>
          <h1>{user.businessName}</h1>
        </div>
        <Link to="/create" className="button"><Icon name="plus" />Create post</Link>
      </header>
      <Notice />
      <WithPosts>
        {(posts) => {
          const next = upcoming(posts);
          const count = (id) => posts.filter((post) => statusOf(post).id === id).length;
          const stats = [
            ['Next 7 days', 'calendar', next.filter((p) => toZone(p.scheduledAt, user.timezone).isBefore(weekEnd)).length],
            ['Planned', 'clock', next.length],
            ['Drafts', 'edit', count('draft')],
            ['Not sent', 'alert', count('failed')],
          ];
          return (
            <>
              <dl className="stats">
                {stats.map(([label, icon, value]) => (
                  <div key={label} className="card stat">
                    <dt className="with-icon"><Icon name={icon} />{label}</dt><dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="section-head">
                <h2>Coming up</h2>
                <Link to="/calendar" className="with-icon">Open calendar<Icon name="right" /></Link>
              </div>
              {next.length ? (
                <div className="stack">{next.slice(0, 5).map((post) => <PostCard key={post.id} post={post} />)}</div>
              ) : (
                <Empty icon="calendar">
                  <p>Nothing planned yet.</p>
                  <Link to="/create" className="button button-quiet"><Icon name="plus" />Plan a post</Link>
                </Empty>
              )}
            </>
          );
        }}
      </WithPosts>
    </>
  );
}

export default Home;
