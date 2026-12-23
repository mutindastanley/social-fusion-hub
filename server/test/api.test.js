// Runs the API against a throwaway database on the local MongoDB. Start it with: npm test
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const mongoose = require('mongoose');
const os = require('os');
const path = require('path');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const createApp = require('../app');
const createMeta = require('../meta');
const createSecrets = require('../secrets');
const { Post, Session, User } = require('../models');

const DB = `sfh_test_${process.pid}`;
const SECRET = 'test-only';
const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfh-test-'));
const BROKEN_PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const MP4 = Buffer.from('000000186674797069736f6d00000000', 'hex');
const JP2 = Buffer.from('00000014667479706a7032200000000000', 'hex');
const tomorrow = () => new Date(Date.now() + 86400000).toISOString();
const files = () => fs.readdirSync(uploadsDir).length;

let PNG;
let server;
let base;
let counter = 0;

const listen = (options) => new Promise((resolve) => {
  const s = createApp({
    jwtSecret: SECRET, uploadsDir, meta: createMeta({}), secrets: createSecrets(SECRET), authLimit: 1000, ...options,
  })
    .listen(0, '127.0.0.1', () => resolve(s));
});

const call = async (method, url, { body, cookie, form, at = base } = {}) => {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(at + url, { method, headers, body: form || (body && JSON.stringify(body)) });
  const type = res.headers.get('content-type') || '';
  return {
    status: res.status,
    headers: res.headers,
    cookie: (res.headers.get('set-cookie') || '').split(';')[0],
    data: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()),
  };
};

const signUp = async () => {
  counter += 1;
  const email = `user${counter}@example.com`;
  const res = await call('POST', '/api/auth/register', {
    body: { email, password: 'long-enough', businessName: 'Test Shop' },
  });
  assert.equal(res.status, 201);
  return { email, cookie: res.cookie, res };
};

const form = (fields = {}, media = []) => {
  const f = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    f.append(key, typeof value === 'string' ? value : JSON.stringify(value));
  });
  media.forEach((data, i) => f.append('media', new Blob([data], { type: 'image/png' }), `file${i}`));
  return f;
};

before(async () => {
  PNG = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#4f46e5' } }).png().toBuffer();
  await mongoose.connect(`mongodb://127.0.0.1:27017/${DB}`, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), Post.init()]);
  server = await listen();
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) server.close();
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  fs.rmSync(uploadsDir, { recursive: true, force: true });
});

test('sign-up starts a session in a cookie that scripts cannot read', async () => {
  const { cookie, res, email } = await signUp();
  assert.match(res.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(res.headers.get('set-cookie'), /SameSite=Lax/i);
  assert.equal(JSON.stringify(res.data).includes('password'), false);
  const me = await call('GET', '/api/me', { cookie });
  assert.equal(me.data.user.email, email);
});

test('sign-up keeps the time zone it is sent, or uses UTC when it cannot', async () => {
  const cases = [
    ['America/New_York', 'America/New_York'], [undefined, 'UTC'], ['', 'UTC'], ['Mars/Base', 'UTC'], [{ $ne: null }, 'UTC'],
  ];
  for (const [i, [timezone, expected]] of cases.entries()) {
    const body = { email: `zone${i}@example.com`, password: 'long-enough', businessName: 'Shop', timezone };
    const res = await call('POST', '/api/auth/register', { body });
    assert.equal(res.status, 201);
    const me = await call('GET', '/api/me', { cookie: res.cookie });
    assert.equal(me.data.user.timezone, expected);
  }
});

test('sign-up rejects duplicates and bad details with clear messages', async () => {
  const { email } = await signUp();
  const good = { email: 'new@example.com', password: 'long-enough', businessName: 'Shop' };
  const duplicate = await call('POST', '/api/auth/register', { body: { ...good, email: email.toUpperCase() } });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.message, 'That email is already registered');
  for (const bad of [{ email: 'nope' }, { password: 'short' }, { businessName: ' ' }, { email: { $ne: null } }, { email: `x@${'a.'.repeat(40000)} b` }]) {
    const started = Date.now();
    const res = await call('POST', '/api/auth/register', { body: { ...good, ...bad } });
    assert.equal(res.status, 400, JSON.stringify(bad).slice(0, 80));
    assert.ok(Date.now() - started < 1000, 'bad details are rejected quickly');
  }
});

test('login checks the password and logout ends the session', async () => {
  const { email } = await signUp();
  const wrong = await call('POST', '/api/auth/login', { body: { email, password: 'wrong-password' } });
  assert.equal(wrong.status, 400);
  const injected = await call('POST', '/api/auth/login', { body: { email: { $ne: null }, password: 'long-enough' } });
  assert.equal(injected.status, 400);
  const ok = await call('POST', '/api/auth/login', { body: { email, password: 'long-enough' } });
  assert.equal(ok.status, 200);
  const out = await call('POST', '/api/auth/logout', { cookie: ok.cookie });
  assert.equal(out.cookie, 'sfh_session=');
  assert.equal((await call('GET', '/api/me', { cookie: ok.cookie })).status, 401, 'a copied cookie stops working');
});

test('missing, forged and expired sessions are rejected', async () => {
  await signUp();
  const { _id: sid } = await Session.findOne();
  const forged = jwt.sign({ sid }, 'other-secret');
  const expired = jwt.sign({ sid }, SECRET, { expiresIn: -10 });
  for (const token of ['', 'junk', forged, expired]) {
    for (const url of ['/api/me', '/api/posts']) {
      const res = await call('GET', url, { cookie: `sfh_session=${token}` });
      assert.equal(res.status, 401);
    }
  }
});

test('repeated failed logins are blocked', async () => {
  const limited = await listen({ authLimit: 3 });
  const at = `http://127.0.0.1:${limited.address().port}`;
  const attempt = () => call('POST', '/api/auth/login', { at, body: { email: 'a@b.co', password: 'x' } });
  for (let i = 0; i < 3; i += 1) assert.equal((await attempt()).status, 400);
  assert.equal((await attempt()).status, 429);
  limited.close();
});

test('profile changes are saved and checked', async () => {
  const { cookie } = await signUp();
  const profile = { businessName: 'New name', contactEmail: 'hi@example.com', timezone: 'Europe/London' };
  assert.equal((await call('PATCH', '/api/me', { cookie, body: profile })).status, 200);
  assert.equal((await call('GET', '/api/me', { cookie })).data.user.businessName, 'New name');
  assert.equal((await call('PATCH', '/api/me', { cookie, body: { ...profile, timezone: 'Mars/Base' } })).status, 400);
});

test('a bio is saved, kept by other changes and limited in length', async () => {
  const { cookie, res } = await signUp();
  assert.equal(res.data.user.bio, '');
  const patch = (body) => call('PATCH', '/api/me', { cookie, body });
  assert.equal((await patch({ bio: ' Fresh bread\nevery day ' })).data.user.bio, 'Fresh bread\nevery day');
  assert.equal((await patch({ theme: 'night' })).data.user.bio, 'Fresh bread\nevery day');
  assert.equal((await patch({ bio: 'a'.repeat(161) })).status, 400);
  assert.equal((await patch({ bio: 'a'.repeat(160) })).status, 200);
  assert.equal((await patch({ bio: '' })).data.user.bio, '');
});

const pictureForm = (...pictures) => {
  const f = new FormData();
  pictures.forEach((data) => f.append('picture', new Blob([data], { type: 'image/png' }), 'me.png'));
  return f;
};

test('a profile picture can be added, replaced and removed', async () => {
  const { cookie, res } = await signUp();
  const other = await signUp();
  assert.equal(res.data.user.picture, null);
  assert.equal((await call('GET', '/api/me/picture', { cookie })).status, 404);

  // Photos can carry hidden details, such as where they were taken
  const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#4f46e5' } })
    .withExif({ IFD0: { Copyright: 'secret-place' } }).jpeg().toBuffer();
  assert.ok(photo.includes('secret-place'));
  const added = await call('PUT', '/api/me/picture', { cookie, form: pictureForm(photo) });
  assert.equal(added.status, 200);
  assert.ok(JSON.stringify(added.data).length < 1000, 'the image itself is not part of the profile');
  const image = await call('GET', added.data.user.picture, { cookie });
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.equal(image.data.includes('secret-place'), false);
  const { width, height, format } = await sharp(image.data).metadata();
  assert.deepEqual({ width, height, format }, { width: 320, height: 320, format: 'jpeg' });

  assert.equal((await call('GET', '/api/me/picture')).status, 401);
  assert.equal((await call('GET', '/api/me/picture', { cookie: other.cookie })).status, 404);

  // Other profile changes keep the picture
  await call('PATCH', '/api/me', { cookie, body: { businessName: 'New name' } });
  assert.equal((await call('GET', '/api/me/picture', { cookie })).status, 200);

  const replaced = await call('PUT', '/api/me/picture', { cookie, form: pictureForm(PNG) });
  assert.notEqual(replaced.data.user.picture, added.data.user.picture);

  assert.equal((await call('DELETE', '/api/me/picture', { cookie })).data.user.picture, null);
  assert.equal((await call('GET', '/api/me/picture', { cookie })).status, 404);
});

test('files that are not usable pictures are refused and the old picture stays', async () => {
  const { cookie } = await signUp();
  const put = (f) => call('PUT', '/api/me/picture', { cookie, form: f });
  assert.equal((await put(pictureForm(PNG))).status, 200);
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
  for (const bad of [BROKEN_PNG, MP4, svg, Buffer.from('hello')]) {
    assert.equal((await put(pictureForm(bad))).status, 400);
  }
  assert.equal((await put(pictureForm())).status, 400);
  assert.equal((await put(pictureForm(PNG, PNG))).status, 400);
  assert.equal((await put(pictureForm(Buffer.alloc(10 * 1024 * 1024 + 1)))).status, 413);
  assert.equal((await call('GET', '/api/me/picture', { cookie })).status, 200);
  assert.equal((await call('PUT', '/api/me/picture', { form: pictureForm(PNG) })).status, 401);
});

test('a style can be chosen without changing the rest of the profile', async () => {
  const { cookie, res } = await signUp();
  assert.equal(res.data.user.theme, 'bright');
  assert.equal((await call('PATCH', '/api/me', { cookie, body: { theme: 'night' } })).status, 200);
  for (const theme of ['neon', '', null, ['night']]) {
    assert.equal((await call('PATCH', '/api/me', { cookie, body: { theme } })).status, 400);
  }
  const { user } = (await call('GET', '/api/me', { cookie })).data;
  assert.deepEqual(user, { ...res.data.user, theme: 'night' });
});

test('a draft can be saved incomplete, edited, planned and deleted', async () => {
  const { cookie } = await signUp();
  const start = files();
  const draft = await call('POST', '/api/posts', { cookie, form: form({ caption: 'Hello' }) });
  assert.equal(draft.status, 201);
  assert.equal(draft.data.post.status, 'draft');

  const url = `/api/posts/${draft.data.post.id}`;
  const fields = {
    caption: 'Hello',
    channels: ['facebook', 'instagram'],
    channelCaptions: { instagram: 'Hello IG' },
    status: 'planned',
    scheduledAt: tomorrow(),
  };
  const planned = await call('PATCH', url, { cookie, form: form(fields, [PNG]) });
  assert.equal(planned.status, 200);
  assert.equal(planned.data.post.channelCaptions.instagram, 'Hello IG');
  assert.equal(files(), start + 1);

  const media = await call('GET', planned.data.post.media[0].url, { cookie });
  assert.equal(media.headers.get('content-type'), 'image/jpeg');
  assert.equal((await sharp(media.data).metadata()).format, 'jpeg');

  const kept = await call('PATCH', url, { cookie, form: form({ ...fields, caption: 'Edited' }) });
  assert.equal(kept.data.post.media.length, 1);
  const swapped = await call('PATCH', url, { cookie, form: form({}, [MP4]) });
  assert.equal(swapped.data.post.caption, 'Edited', 'fields that are not sent stay the same');
  assert.deepEqual(swapped.data.post.channels, fields.channels);
  assert.equal(swapped.data.post.scheduledAt, fields.scheduledAt);
  assert.equal(swapped.data.post.status, 'planned');
  assert.equal(swapped.data.post.media[0].type, 'video');
  assert.equal(files(), start + 1, 'replaced media is deleted');

  assert.equal((await call('GET', '/api/posts', { cookie })).data.posts.length, 1);
  assert.equal((await call('DELETE', url, { cookie })).status, 200);
  assert.equal(files(), start);
  assert.equal((await call('GET', url, { cookie })).status, 404);
});

test('posts that break a rule are rejected and leave no files behind', async () => {
  const { cookie } = await signUp();
  const start = files();
  const ok = { caption: 'Hi', channels: ['facebook'], status: 'planned', scheduledAt: tomorrow() };
  const cases = [
    [{ ...ok, channels: [] }, [PNG], /at least one channel/],
    [{ ...ok, channels: ['tiktok'] }, [PNG], /available channels/],
    [{ ...ok, scheduledAt: '' }, [PNG], /date and time/],
    [{ ...ok, scheduledAt: '2020-01-01T00:00:00Z' }, [PNG], /future/],
    [{ ...ok, caption: ' ' }, [], /caption, an image or a video/],
    [{ ...ok, channels: ['instagram'] }, [], /Instagram: add an image/],
    [{ ...ok, channels: ['instagram'], caption: 'x'.repeat(2201) }, [PNG], /2200/],
    [ok, [Buffer.from('<script>alert(1)</script>')], /JPG, PNG or WebP/],
    [ok, [JP2], /JPG, PNG or WebP/],
    [ok, [BROKEN_PNG], /could not be read/],
    [ok, [PNG, MP4],/images or one video/],
    [ok, [PNG, PNG, PNG, PNG, PNG], /4 images/],
  ];
  for (const [fields, media, message] of cases) {
    const res = await call('POST', '/api/posts', { cookie, form: form(fields, media) });
    assert.equal(res.status, 400, String(message));
    assert.match(res.data.message, message);
  }
  assert.equal(files(), start);
  assert.equal((await call('GET', '/api/posts', { cookie })).data.posts.length, 0);
});

test('overlapping edits do not mix or leave files behind', async () => {
  const { cookie } = await signUp();
  const start = files();
  const { data } = await call('POST', '/api/posts', { cookie, form: form({ caption: 'Start' }, [PNG]) });
  const edits = await Promise.all([1, 2, 3, 4].map((n) => (
    call('PATCH', `/api/posts/${data.post.id}`, { cookie, form: form({ caption: `Edit ${n}` }, [PNG]) })
  )));
  assert.ok(edits.some((res) => res.status === 200));
  assert.ok(edits.every((res) => [200, 409].includes(res.status)));
  assert.equal(files(), start + 1);
});

test('one business cannot see or change another business\'s posts', async () => {
  const owner = await signUp();
  const other = await signUp();
  const { data } = await call('POST', '/api/posts', { cookie: owner.cookie, form: form({ caption: 'Secret' }, [PNG]) });
  const url = `/api/posts/${data.post.id}`;
  assert.equal((await call('GET', url, { cookie: other.cookie })).status, 404);
  assert.equal((await call('GET', data.post.media[0].url, { cookie: other.cookie })).status, 404);
  assert.equal((await call('PATCH', url, { cookie: other.cookie, form: form({ caption: 'x' }) })).status, 404);
  assert.equal((await call('DELETE', url, { cookie: other.cookie })).status, 404);
  assert.equal((await call('GET', '/api/posts', { cookie: other.cookie })).data.posts.length, 0);
  assert.equal((await call('GET', '/api/posts/not-an-id', { cookie: owner.cookie })).status, 404);
});
