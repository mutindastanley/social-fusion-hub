import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import moment from 'moment-timezone';
import App from './App';
import { fromInput, onDay, statusOf, today, toInput, toZone } from './posts';

const reply = (status, data) => Promise.resolve({ ok: status < 400, status, json: async () => data });
const user = { email: 'a@example.com', businessName: 'Test Shop', contactEmail: '', timezone: 'Africa/Nairobi' };

const channels = { available: true, canReachMedia: true, connected: [], pages: [] };

const open = (path, me, channelsReply = reply(200, channels)) => {
  window.history.pushState({}, '', path);
  global.fetch = jest.fn((url) => {
    if (url === '/api/channels') return channelsReply;
    if (url !== '/api/me') return reply(200, { posts: [] });
    return me ? reply(200, { user: me }) : reply(401, { message: 'Please log in to continue' });
  });
  render(<App />);
};

test('a logged-out visitor sees the welcome page', async () => {
  open('/');
  expect(await screen.findByText('Get started')).toBeInTheDocument();
  expect(screen.getByText('Velquista')).toBeInTheDocument();
});

test('app pages send a logged-out visitor to login', async () => {
  open('/calendar');
  expect(await screen.findByText('Hello again!')).toBeInTheDocument();
  expect(window.location.pathname).toBe('/login');
});

test('sign-up sends the time zone of the device', async () => {
  const guess = jest.spyOn(moment.tz, 'guess').mockReturnValue('America/New_York');
  open('/signup');
  fireEvent.change(await screen.findByLabelText('Business name'), { target: { value: 'Test Shop' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'long-enough' } });
  global.fetch.mockImplementation(() => reply(400, { message: 'Stop here' }));
  fireEvent.click(screen.getByText('Create account'));
  expect(await screen.findByText('Stop here')).toBeInTheDocument();
  const [url, options] = global.fetch.mock.calls[global.fetch.mock.calls.length - 1];
  expect(url).toBe('/api/auth/register');
  expect(JSON.parse(options.body).timezone).toBe('America/New_York');
  guess.mockRestore();
});

test('a logged-in business goes straight to its home page', async () => {
  open('/', user);
  expect(await screen.findByText('Test Shop')).toBeInTheDocument();
  expect(await screen.findByText('Nothing planned yet.')).toBeInTheDocument();
  expect(await screen.findByText('Open channels')).toBeInTheDocument();
  expect(window.location.pathname).toBe('/home');
});

test('a business is warned when its posts may not be sent', async () => {
  open('/home', user, reply(200, { ...channels, canReachMedia: false }));
  expect(await screen.findByText('Open channels')).toBeInTheDocument();
  expect(screen.getByText(/once the app is online/)).toBeInTheDocument();
});

test('a business is warned when its channels cannot be checked', async () => {
  open('/home', user, reply(500, { message: 'Broken' }));
  expect(await screen.findByText(/couldn't check your channels/)).toBeInTheDocument();
});

const openProfile = async (saveReply) => {
  open('/profile', { ...user, theme: 'night' });
  const magazine = await screen.findByLabelText('Magazine');
  expect(document.documentElement.dataset.theme).toBe('night');
  global.fetch.mockImplementation(() => saveReply);
  fireEvent.click(magazine);
  return magazine;
};

test('a business can switch style in its profile', async () => {
  const magazine = await openProfile(reply(200, { user: { ...user, theme: 'magazine' } }));
  expect(document.documentElement.dataset.theme).toBe('magazine');
  expect(magazine).toBeChecked();
  await waitFor(() => expect(global.fetch).toHaveBeenLastCalledWith(
    '/api/me',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ theme: 'magazine' }) }),
  ));
});

test('the style goes back when it cannot be saved', async () => {
  await openProfile(reply(500, { message: 'Broken' }));
  expect(await screen.findByText('Broken')).toBeInTheDocument();
  expect(document.documentElement.dataset.theme).toBe('night');
  expect(screen.getByLabelText('Night studio')).toBeChecked();
});

test('an early failed save does not undo a later choice', async () => {
  open('/profile', { ...user, theme: 'bright' });
  const night = await screen.findByLabelText('Night studio');
  const saves = [reply(500, { message: 'Broken' }), reply(200, {}), reply(200, {})];
  global.fetch = jest.fn(() => saves.shift());
  fireEvent.click(night);
  fireEvent.click(screen.getByLabelText('Magazine'));
  fireEvent.click(night);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3));
  await act(async () => {});
  expect(document.documentElement.dataset.theme).toBe('night');
  expect(screen.queryByText('Broken')).not.toBeInTheDocument();
});

test('a failed save goes back to the style the account has now', async () => {
  open('/profile', { ...user, theme: 'night' });
  const magazine = await screen.findByLabelText('Magazine');
  // The style was changed on another device, and saving the profile brings that change here
  global.fetch = jest.fn(() => reply(200, { user: { ...user, theme: 'bright' } }));
  fireEvent.click(screen.getByText('Save changes'));
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('bright'));
  global.fetch = jest.fn(() => reply(500, { message: 'Broken' }));
  fireEvent.click(magazine);
  expect(await screen.findByText('Broken')).toBeInTheDocument();
  expect(document.documentElement.dataset.theme).toBe('bright');
});

test('a business can add and remove a profile picture', async () => {
  open('/profile', user);
  const input = await screen.findByLabelText('Upload profile picture');
  fireEvent.change(screen.getByLabelText('Bio'), { target: { value: 'Not saved yet' } });
  const file = new File(['x'], 'me.png', { type: 'image/png' });

  global.fetch = jest.fn(() => reply(400, { message: 'Use a JPG, PNG or WebP image' }));
  fireEvent.change(input, { target: { files: [file] } });
  expect(await screen.findByText('Use a JPG, PNG or WebP image')).toBeInTheDocument();

  global.fetch = jest.fn(() => reply(200, { user: { ...user, picture: '/api/me/picture?v=1' } }));
  fireEvent.change(input, { target: { files: [file] } });
  expect(await screen.findByAltText('Your profile')).toHaveAttribute('src', '/api/me/picture?v=1');
  expect(global.fetch.mock.calls[0][1].body.get('picture').name).toBe('me.png');
  expect(screen.queryByText('Use a JPG, PNG or WebP image')).not.toBeInTheDocument();

  global.fetch = jest.fn(() => reply(200, { user: { ...user, picture: null } }));
  fireEvent.click(await screen.findByText('Remove picture'));
  await waitFor(() => expect(screen.queryByAltText('Your profile')).not.toBeInTheDocument());
  expect(screen.getByLabelText('Bio')).toHaveValue('Not saved yet');
});

test('a picture that is too large is not sent', async () => {
  open('/profile', user);
  const input = await screen.findByLabelText('Upload profile picture');
  const file = new File(['x'], 'me.png', { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024 + 1 });
  global.fetch = jest.fn();
  fireEvent.change(input, { target: { files: [file] } });
  expect(await screen.findByText('Pictures can be up to 10 MB')).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

test('a business can save its bio', async () => {
  open('/profile', user);
  fireEvent.change(await screen.findByLabelText('Bio'), { target: { value: 'Fresh bread' } });
  expect(screen.getByText(/11 of 160/)).toBeInTheDocument();
  global.fetch = jest.fn(() => reply(200, { user: { ...user, bio: 'Fresh bread' } }));
  fireEvent.click(screen.getByText('Save changes'));
  expect(await screen.findByText('Saved')).toBeInTheDocument();
  expect(JSON.parse(global.fetch.mock.calls[0][1].body).bio).toBe('Fresh bread');
});

test('times are entered and shown in the business time zone', () => {
  const iso = fromInput('2030-01-15T01:00', 'Africa/Nairobi');
  expect(iso).toBe('2030-01-14T22:00:00.000Z');
  expect(toInput(iso, 'Africa/Nairobi')).toBe('2030-01-15T01:00');
  const posts = [{ scheduledAt: iso }];
  expect(onDay(posts, toZone('2030-01-15T12:00', 'Africa/Nairobi'))).toHaveLength(1);
  expect(onDay(posts, toZone('2030-01-14T12:00', 'Africa/Nairobi'))).toHaveLength(0);
  expect(today('Africa/Nairobi').format('HH:mm')).toBe('00:00');
});

test('a post shows what happened to it', () => {
  const failed = (...states) => ({ status: 'failed', results: states.map((state) => ({ state })) });
  expect(statusOf({ status: 'planned', scheduledAt: '2020-01-01T00:00:00Z' }).label).toBe('Sending');
  expect(statusOf(failed('failed')).label).toBe('Not sent');
  expect(statusOf(failed('published', 'failed')).label).toBe('Partly sent');
  expect(statusOf({ status: 'published' }).label).toBe('Published');
  expect(statusOf({ status: 'planned', scheduledAt: '2099-01-01T00:00:00Z' }).label).toBe('Planned');
});
