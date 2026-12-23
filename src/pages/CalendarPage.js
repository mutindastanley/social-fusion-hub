import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import Icon from '../components/Icon';
import { Empty, PostCard, WithPosts } from '../components/ui';
import { onDay, today } from '../posts';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function CalendarPage() {
  const { user } = useAuth();
  const now = today(user.timezone);
  const [view, setView] = useState('month');
  const [selected, setSelected] = useState(now);

  const start = view === 'month'
    ? selected.clone().startOf('month').startOf('isoWeek')
    : selected.clone().startOf('isoWeek');
  const end = view === 'month'
    ? selected.clone().endOf('month').endOf('isoWeek')
    : selected.clone().endOf('isoWeek');
  const days = [];
  for (let day = start.clone(); day.isBefore(end); day = day.clone().add(1, 'day')) days.push(day);

  const move = (amount) => setSelected(selected.clone().add(amount, view));

  return (
    <>
      <header className="page-head">
        <h1>{selected.format('MMMM YYYY')}</h1>
        <div className="chips" role="group" aria-label="Calendar view">
          {['week', 'month'].map((id) => (
            <button key={id} type="button" className="chip" aria-pressed={view === id} onClick={() => setView(id)}>
              {id === 'week' ? 'Week' : 'Month'}
            </button>
          ))}
        </div>
      </header>
      <WithPosts>
        {(posts) => {
          const dayPosts = onDay(posts, selected);
          return (
            <>
              <section className="card" aria-label="Calendar">
                <div className="calendar-nav">
                  <button type="button" className="icon-button" onClick={() => move(-1)} aria-label={`Previous ${view}`}>
                    <Icon name="left" />
                  </button>
                  <button type="button" className="link" onClick={() => setSelected(now)}>Today</button>
                  <button type="button" className="icon-button" onClick={() => move(1)} aria-label={`Next ${view}`}>
                    <Icon name="right" />
                  </button>
                </div>
                <div className="calendar-grid">
                  {WEEKDAYS.map((name) => <span key={name} className="weekday" aria-hidden="true">{name}</span>)}
                  {days.map((day) => {
                    const list = onDay(posts, day);
                    const classes = ['day'];
                    if (view === 'month' && !day.isSame(selected, 'month')) classes.push('day-other');
                    if (day.isSame(now, 'day')) classes.push('day-today');
                    return (
                      <button
                        key={day.format('YYYY-MM-DD')}
                        type="button"
                        className={classes.join(' ')}
                        aria-pressed={day.isSame(selected, 'day')}
                        aria-label={`${day.format('dddd D MMMM')}, ${list.length} ${list.length === 1 ? 'post' : 'posts'}`}
                        onClick={() => setSelected(day)}
                      >
                        {day.date()}
                        <span className="dots">
                          {[...new Set(list.flatMap((post) => (post.channels.length ? post.channels : ['none'])))]
                            .map((id) => <i key={id} className={`dot dot-${id}`} />)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="legend">
                  <span><i className="dot dot-facebook" /> Facebook</span>
                  <span><i className="dot dot-instagram" /> Instagram</span>
                  <span><i className="dot dot-none" /> No channel yet</span>
                </p>
              </section>
              <div className="section-head">
                <h2>{selected.format('dddd D MMMM')}</h2>
                {!selected.isBefore(now) && (
                  <Link to={`/create?date=${selected.format('YYYY-MM-DD')}`} className="with-icon"><Icon name="plus" />Add post</Link>
                )}
              </div>
              {dayPosts.length ? (
                <div className="stack">
                  {dayPosts.map((post) => <PostCard key={post.id} post={post} showDate={false} />)}
                </div>
              ) : <Empty icon="calendar"><p>No posts on this day.</p></Empty>}
            </>
          );
        }}
      </WithPosts>
    </>
  );
}

export default CalendarPage;
