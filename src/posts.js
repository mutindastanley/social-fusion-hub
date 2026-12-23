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
  switch (post.status) {
    case 'draft': return { id: 'draft', label: 'Draft' };
    case 'published': return { id: 'published', label: 'Published' };
    case 'failed': {
      const partly = post.results.some(({ state }) => state === 'published');
      return { id: 'failed', label: partly ? 'Partly sent' : 'Not sent' };
    }
    default:
      // The server picks up a planned post within seconds of its time
      return post.status === 'publishing' || new Date(post.scheduledAt) <= new Date()
        ? { id: 'publishing', label: 'Sending' }
        : { id: 'planned', label: 'Planned' };
  }
};

export const upcoming = (posts) => posts.filter((post) => statusOf(post).id === 'planned');

export const onDay = (posts, day) => {
  const key = day.format('YYYY-MM-DD');
  return posts.filter((post) => (
    post.scheduledAt && toZone(post.scheduledAt, day.tz()).format('YYYY-MM-DD') === key
  ));
};
