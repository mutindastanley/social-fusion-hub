import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { Notice, PostCard, WithPosts } from '../components/ui';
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
        <Link to="/create" className="button">Create post</Link>
      </header>
      <Notice />
      <WithPosts>
        {(posts) => {
          const next = upcoming(posts);
          const count = (id) => posts.filter((post) => statusOf(post).id === id).length;
          const stats = [
            ['Next 7 days', next.filter((p) => toZone(p.scheduledAt, user.timezone).isBefore(weekEnd)).length],
            ['Planned', next.length],
            ['Drafts', count('draft')],
            ['Not sent', count('missed')],
          ];
          return (
            <>
              <dl className="stats">
                {stats.map(([label, value]) => (
                  <div key={label} className="card stat"><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
              <div className="section-head">
                <h2>Coming up</h2>
                <Link to="/calendar">Open calendar</Link>
              </div>
              {next.length ? (
                <div className="stack">{next.slice(0, 5).map((post) => <PostCard key={post.id} post={post} />)}</div>
              ) : (
                <div className="card empty">
                  <p>Nothing planned yet.</p>
                  <Link to="/create" className="button button-quiet">Plan a post</Link>
                </div>
              )}
            </>
          );
        }}
      </WithPosts>
    </>
  );
}

export default Home;
