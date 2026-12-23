import moment from 'moment-timezone';

const INPUT = 'YYYY-MM-DDTHH:mm';

// All times are shown and entered in the business's time zone
export const toZone = (value, timezone) => moment.tz(value, timezone);
export const today = (timezone) => moment.tz(timezone).startOf('day');
export const toInput = (value, timezone) => (value ? toZone(value, timezone).format(INPUT) : '');
export const fromInput = (value, timezone) => (
  value ? moment.tz(value, INPUT, timezone).toISOString() : ''
);

export const statusOf = (post) => {
  if (post.status === 'draft') return { id: 'draft', label: 'Draft' };
  // Publishing isn't connected yet, so a planned post whose time has passed was not sent
  if (new Date(post.scheduledAt) <= new Date()) return { id: 'missed', label: 'Not sent' };
  return { id: 'planned', label: 'Planned' };
};

export const upcoming = (posts) => posts.filter((post) => statusOf(post).id === 'planned');

export const onDay = (posts, day) => {
  const key = day.format('YYYY-MM-DD');
  return posts.filter((post) => (
    post.scheduledAt && toZone(post.scheduledAt, day.tz()).format('YYYY-MM-DD') === key
  ));
};
