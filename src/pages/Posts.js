import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import { Empty, PostCard, WithPosts } from '../components/ui';
import { statusOf } from '../posts';

const filters = [
  { id: 'all', label: 'All' },
  { id: 'planned', label: 'Planned' },
  { id: 'draft', label: 'Drafts' },
  { id: 'published', label: 'Published' },
  { id: 'failed', label: 'Not sent' },
];

function Posts() {
  const [filter, setFilter] = useState('all');
  return (
    <>
      <header className="page-head">
        <h1>Posts</h1>
        <Link to="/create" className="button"><Icon name="plus" />Create post</Link>
      </header>
      <div className="chips" role="group" aria-label="Filter posts">
        {filters.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="chip"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <WithPosts>
        {(posts) => {
          const shown = posts.filter((post) => filter === 'all' || statusOf(post).id === filter);
          if (!shown.length) return <Empty icon="posts"><p>No posts here yet.</p></Empty>;
          return <div className="stack">{shown.map((post) => <PostCard key={post.id} post={post} />)}</div>;
        }}
      </WithPosts>
    </>
  );
}

export default Posts;
