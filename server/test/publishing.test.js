// Tests connecting and publishing against a small stand-in for Meta. Nothing leaves this computer.
const { after, before, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const mongoose = require('mongoose');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const createApp = require('../app');
const createMeta = require('../meta');
const createPublisher = require('../publisher');
const createSecrets = require('../secrets');
const { Channel, PageChoice, Post, User } = require('../models');

const SECRET = 'test-only';
const MINUTE = 60000;
const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfh-pub-'));
const secrets = createSecrets(SECRET);
const MP4 = Buffer.from('000000186674797069736f6d00000000', 'hex');

let base;
let publish;
let appServer;
let metaServer;
let clock;
let counter = 0;

// ---------- Stand-in for Meta ----------
let calls; // every request, with its fields
let replies; // replies to use instead of the normal one, per "METHOD path"
let pages;
const page = (id, instagram) => ({
  id,
  name: `Page ${id}`,
  access_token: `token-${id}`,
  tasks: ['CREATE_CONTENT'],
  ...(instagram && { instagram_business_account: { id: instagram, username: `ig_${instagram}` } }),
});
const metaReply = (method, route, fields) => {
  const key = `${method} ${route}`;
  if (replies[key] && replies[key].length) return replies[key].shift();
  if (route === 'oauth/access_token') return { access_token: fields.code ? 'short' : 'long' };
  if (route === 'me/accounts') return { data: pages };
  if (method === 'GET' && fields.fields === 'status_code') return { status_code: 'FINISHED' };
  if (method === 'GET' && fields.fields === 'permalink') return { permalink: 'https://instagram.example/p/1' };
  return { id: `id-${calls.length}` };
};
const refuse = (code, message) => ({ error: { code, message } });
const sent = (route) => calls.filter((c) => c.method === 'POST' && c.route === route);

const startMeta = () => new Promise((resolve) => {
  const s = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://meta');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const fields = Object.fromEntries(url.searchParams);
    if (chunks.length) {
      const parsed = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': req.headers['content-type'] } }).formData();
      parsed.forEach((value, key) => { fields[key] = value; });
    }
    const route = url.pathname.replace(/^\/v[\d.]+\//, '');
    calls.push({ method: req.method, route, fields });
    const reply = metaReply(req.method, route, fields);
    if (reply === 'hang up') return req.socket.destroy();
    res.setHeader('Content-Type', 'application/json');
    const { httpStatus = reply.error ? 400 : 200, ...data } = reply;
    res.statusCode = httpStatus;
    res.end(JSON.stringify(data));
  }).listen(0, '127.0.0.1', () => resolve(s));
});

// ---------- Helpers ----------
const call = async (method, url, { cookie, body, form } = {}) => {
  const res = await fetch(base + url, {
    method,
    redirect: 'manual',
    headers: { ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    body: form || (body && JSON.stringify(body)),
  });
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
  const res = await call('POST', '/api/auth/register', {
    body: { email: `pub${counter}@example.com`, password: 'long-enough', businessName: 'Shop' },
  });
  return res.cookie;
};
const connect = async (cookie) => {
  const { data } = await call('POST', '/api/channels/meta/start', { cookie });
  const state = new URL(data.url).searchParams.get('state');
  return call('GET', `/api/channels/meta/callback?code=abc&state=${state}`, { cookie });
};
const ready = async () => {
  const cookie = await signUp();
  await connect(cookie);
  calls = [];
  return cookie;
};
const image = (width = 800, height = 800) => (
  sharp({ create: { width, height, channels: 4, background: '#4f46e580' } }).png().toBuffer()
);
const plan = async (cookie, fields = {}, media = [], id = '') => {
  const form = new FormData();
  Object.entries({
    status: 'planned',
    caption: 'Hello',
    channels: '["facebook"]',
    scheduledAt: new Date(Date.now() + 10 * MINUTE).toISOString(),
    ...fields,
  }).forEach(([key, value]) => form.append(key, value));
  media.forEach((data, i) => form.append('media', new Blob([data]), `f${i}`));
  const res = await call(id ? 'PATCH' : 'POST', `/api/posts${id && `/${id}`}`, { cookie, form });
  assert.ok(res.status < 300, JSON.stringify(res.data));
  return res.data.post.id;
};
const runAt = async (minutes) => {
  clock = Date.now() + minutes * MINUTE;
  await publish();
};
const read = async (cookie, id) => (await call('GET', `/api/posts/${id}`, { cookie })).data.post;

before(async () => {
  await mongoose.connect(`mongodb://127.0.0.1:27017/sfh_test_pub_${process.pid}`, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User, Post, Channel, PageChoice].map((model) => model.init()));
  metaServer = await startMeta();
  const graphUrl = `http://127.0.0.1:${metaServer.address().port}`;
  const meta = createMeta({ appId: 'app', appSecret: 'shh', graphUrl, videoUrl: graphUrl });
  const publicUrl = 'https://hub.example';
  publish = createPublisher({ meta, secrets, uploadsDir, publicUrl, now: () => new Date(clock) });
  await new Promise((resolve) => {
    appServer = createApp({
      jwtSecret: SECRET, uploadsDir, meta, secrets, publicUrl, apiUrl: publicUrl, siteUrl: publicUrl, authLimit: 1000,
    }).listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${appServer.address().port}`;
});

beforeEach(async () => {
  calls = [];
  replies = {};
  pages = [page('1', '9')];
  await Post.deleteMany({});
});

after(async () => {
  [appServer, metaServer].filter(Boolean).forEach((s) => { s.close(); s.closeAllConnections(); });
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  fs.rmSync(uploadsDir, { recursive: true, force: true });
});

// ---------- Connecting ----------
test('connecting saves the Page and Instagram with encrypted tokens', async () => {
  const cookie = await signUp();
  const res = await connect(cookie);
  assert.equal(res.headers.get('location'), 'https://hub.example/channels?result=connected');
  const { data } = await call('GET', '/api/channels', { cookie });
  assert.deepEqual(data.connected.map(({ id, name }) => [id, name]).sort(), [['facebook', 'Page 1'], ['instagram', 'ig_9']]);
  assert.equal(JSON.stringify(data).includes('token-1'), false);
  const saved = await Channel.find();
  assert.ok(saved.every(({ token }) => !token.includes('token-1') && secrets.decrypt(token) === 'token-1'));
  await call('DELETE', '/api/channels/instagram', { cookie });
  assert.equal((await call('GET', '/api/channels', { cookie })).data.connected.length, 1);
});

test('a business with several Pages chooses one', async () => {
  pages = [page('1', '9'), page('2')];
  const cookie = await signUp();
  assert.match((await connect(cookie)).headers.get('location'), /result=choose/);
  assert.equal((await call('GET', '/api/channels', { cookie })).data.pages.length, 2);
  assert.equal((await call('POST', '/api/channels/meta/page', { cookie, body: { id: '3' } })).status, 400);
  assert.equal((await call('POST', '/api/channels/meta/page', { cookie, body: { id: '2' } })).status, 200);
  const { data } = await call('GET', '/api/channels', { cookie });
  assert.deepEqual(data.connected.map(({ name }) => name), ['Page 2']);
  assert.equal(data.pages.length, 0);
});

test('a Facebook login started by someone else is refused', async () => {
  const attacker = await signUp();
  const victim = await signUp();
  const { data } = await call('POST', '/api/channels/meta/start', { cookie: attacker });
  const state = new URL(data.url).searchParams.get('state');
  for (const query of [`code=abc&state=${state}`, 'code=abc&state=junk', 'code=abc']) {
    const res = await call('GET', `/api/channels/meta/callback?${query}`, { cookie: victim });
    assert.match(res.headers.get('location'), /result=failed/);
  }
  assert.equal((await call('GET', '/api/channels', { cookie: victim })).data.connected.length, 0);
});

// ---------- Publishing ----------
test('a text post goes to Facebook at its time, once', async () => {
  const cookie = await ready();
  const id = await plan(cookie);
  await runAt(5);
  assert.equal(calls.length, 0, 'nothing is sent early');
  await Promise.all([runAt(11), runAt(11)]);
  await runAt(12);
  assert.equal(sent('1/feed').length, 1);
  assert.equal(sent('1/feed')[0].fields.message, 'Hello');
  assert.equal(sent('1/feed')[0].fields.access_token, 'token-1');
  const post = await read(cookie, id);
  assert.equal(post.status, 'published');
  assert.match(post.results[0].url, /^https:\/\/www\.facebook\.com\/id-/);
});

test('one photo, several photos and a video use the right Facebook calls', async () => {
  const cookie = await ready();
  await plan(cookie, {}, [await image()]);
  await runAt(11);
  const [photo] = sent('1/photos');
  assert.equal(photo.fields.caption, 'Hello');
  assert.equal((await sharp(Buffer.from(await photo.fields.source.arrayBuffer())).metadata()).format, 'jpeg');

  calls = [];
  await plan(cookie, {}, [await image(), await image()]);
  await runAt(11);
  assert.deepEqual(sent('1/photos').map(({ fields }) => fields.published), ['false', 'false']);
  assert.match(sent('1/feed')[0].fields['attached_media[1]'], /media_fbid/);

  calls = [];
  await plan(cookie, {}, [MP4]);
  await runAt(11);
  assert.equal(sent('1/videos')[0].fields.description, 'Hello');
});

test('Instagram gets a signed link that works without logging in', async () => {
  const cookie = await ready();
  const id = await plan(cookie, { channels: '["instagram"]', channelCaptions: '{"instagram":"Just IG"}' }, [await image(3000, 3000)]);
  await runAt(11);
  const [{ fields }] = sent('9/media');
  assert.equal(fields.caption, 'Just IG');
  const link = fields.image_url.replace('https://hub.example', '');
  const media = await call('GET', link);
  assert.equal(media.headers.get('content-type'), 'image/jpeg');
  assert.equal((await sharp(media.data).metadata()).width, 1440);
  assert.equal((await call('GET', `${link.slice(0, -2)}00`)).status, 404, 'a changed link fails');
  assert.equal(sent('9/media_publish').length, 1);
  const post = await read(cookie, id);
  assert.equal(post.results[0].url, 'https://instagram.example/p/1');
});

test('several Instagram images become a carousel, and a video becomes a reel', async () => {
  const cookie = await ready();
  await plan(cookie, { channels: '["instagram"]' }, [await image(), await image()]);
  await runAt(11);
  const containers = sent('9/media').map(({ fields }) => fields);
  assert.equal(containers.length, 3);
  assert.equal(containers[2].media_type, 'CAROUSEL');
  assert.equal(containers[2].children.split(',').length, 2);

  calls = [];
  await plan(cookie, { channels: '["instagram"]' }, [MP4]);
  await runAt(11);
  assert.equal(sent('9/media')[0].fields.media_type, 'REELS');
});

test('a video that is still processing is checked again, not sent again', async () => {
  const cookie = await ready();
  const id = await plan(cookie, { channels: '["instagram"]' }, [MP4]);
  const container = 'video-1';
  replies['POST 9/media'] = [{ id: container }];
  replies[`GET ${container}`] = [{ status_code: 'IN_PROGRESS' }, { status_code: 'IN_PROGRESS' }];
  await runAt(11);
  assert.equal((await read(cookie, id)).status, 'publishing');
  await runAt(13);
  await runAt(15);
  assert.equal((await read(cookie, id)).status, 'published');
  assert.equal(sent('9/media').length, 1);
});

test('a temporary refusal is tried 3 more times, then reported', async () => {
  const cookie = await ready();
  const id = await plan(cookie);
  replies['POST 1/feed'] = [1, 2, 3, 4].map(() => refuse(2, 'Service busy'));
  await runAt(11);
  await runAt(11.5);
  assert.equal(sent('1/feed').length, 1, 'it waits before trying again');
  await runAt(13);
  await runAt(19);
  await runAt(35);
  await runAt(60);
  assert.equal(sent('1/feed').length, 4);
  const post = await read(cookie, id);
  assert.equal(post.status, 'failed');
  assert.match(post.results[0].error, /Service busy/);
});

test('after a partial failure only the failed channel is sent again', async () => {
  const cookie = await ready();
  const both = { channels: '["facebook","instagram"]' };
  const id = await plan(cookie, both, [await image()]);
  replies['POST 9/media'] = [refuse(100, 'Bad image')];
  await runAt(11);
  let post = await read(cookie, id);
  assert.equal(post.status, 'failed');
  assert.deepEqual(post.results.map(({ state }) => state), ['published', 'failed']);

  await plan(cookie, both, [], id);
  await runAt(11);
  post = await read(cookie, id);
  assert.equal(post.status, 'published');
  assert.equal(sent('1/photos').length, 1);
});

test('a lost answer is never sent to Facebook twice', async () => {
  const cookie = await ready();
  const id = await plan(cookie);
  replies['POST 1/feed'] = ['hang up'];
  await runAt(11);
  await runAt(20);
  assert.equal(sent('1/feed').length, 1);
  assert.match((await read(cookie, id)).results[0].error, /couldn't confirm/);
});

test('if the server stops while sending, Facebook is not repeated and Instagram is checked', async () => {
  const cookie = await ready();
  const id = await plan(cookie, { channels: '["facebook","instagram"]' }, [await image()]);
  await Post.updateOne({ _id: id }, {
    status: 'publishing',
    'deliveries.0.state': 'sending',
    'deliveries.1.state': 'sending',
    'deliveries.1.containerId': 'c1',
  });
  replies['GET c1'] = [{ status_code: 'PUBLISHED' }];
  await runAt(30);
  const post = await read(cookie, id);
  assert.deepEqual(post.results.map(({ state }) => state), ['failed', 'published']);
  assert.equal(calls.filter(({ method }) => method === 'POST').length, 0);
  assert.equal((await Post.findById(id)).deliveries[1].remoteId, undefined, 'the container ID is not the post ID');
});

test('an interrupted Instagram post gets its link back only when one post fits', async () => {
  const cookie = await ready();
  const at = (minutes) => new Date(Date.now() + minutes * MINUTE).toISOString().replace(/\.\d+Z$/, '+0000');
  const item = (id, caption, minutes) => ({ id, caption, timestamp: at(minutes), permalink: `https://instagram.example/p/${id}` });
  const mine = item('mine', 'Hello\nthere', 11);
  const cases = [
    [{ data: [item('other', 'Bye', 12), mine, item('older', 'Hello there', 1)] }, mine.permalink],
    [{ data: [mine, item('twin', 'Hello there', 12)] }, undefined],
    [{ data: [] }, undefined],
    [refuse(2, 'Service busy'), undefined],
  ];
  for (const [answer, url] of cases) {
    const id = await plan(cookie, { channels: '["instagram"]', caption: 'Hello\nthere' }, [await image()]);
    await Post.updateOne({ _id: id }, {
      status: 'publishing', 'deliveries.0.state': 'sending', 'deliveries.0.containerId': 'c1',
    });
    replies['GET c1'] = [{ status_code: 'PUBLISHED' }];
    replies['GET 9/media'] = [answer];
    calls = [];
    await runAt(30);
    const post = await read(cookie, id);
    assert.equal(post.status, 'published');
    assert.equal(post.results[0].url, url);
    assert.equal(calls.filter(({ method }) => method === 'POST').length, 0, 'it is not sent again');
  }
});

test('an answer without a post ID is never shown as published', async () => {
  const cookie = await ready();
  for (const answer of [{ httpStatus: 500 }, { success: false }]) {
    calls = [];
    const id = await plan(cookie);
    replies['POST 1/feed'] = [answer];
    await runAt(11);
    await runAt(20);
    assert.equal(sent('1/feed').length, 1);
    assert.match((await read(cookie, id)).results[0].error, /couldn't confirm/);
  }
});

test('a saved login that can no longer be read asks the business to connect again', async () => {
  const cookie = await ready();
  const id = await plan(cookie);
  const { user } = await Post.findById(id);
  await Channel.updateMany({ user }, { token: createSecrets('changed').encrypt('token-1') });
  const { data } = await call('GET', '/api/channels', { cookie });
  assert.ok(data.connected.length === 2 && data.connected.every(({ needsReconnect }) => needsReconnect));
  await runAt(11);
  assert.match((await read(cookie, id)).results[0].error, /connected again/);
  assert.equal(calls.length, 0);
});

test('an ended Facebook login asks the business to connect again', async () => {
  const cookie = await ready();
  const id = await plan(cookie);
  replies['POST 1/feed'] = [refuse(190, 'Expired')];
  await runAt(11);
  assert.match((await read(cookie, id)).results[0].error, /connected again/);
  const { data } = await call('GET', '/api/channels', { cookie });
  assert.equal(data.connected.find(({ id: channel }) => channel === 'facebook').needsReconnect, true);
});

test('very late posts and posts without a connected channel are not sent', async () => {
  const connected = await ready();
  const late = await plan(connected);
  await runAt(75);
  assert.match((await read(connected, late)).results[0].error, /server was off/);
  const cookie = await signUp();
  const id = await plan(cookie);
  await runAt(11);
  assert.match((await read(cookie, id)).results[0].error, /isn't connected/);
  assert.equal(calls.length, 0);
});

test('posts being sent or already published cannot be changed', async () => {
  const cookie = await ready();
  const id = await plan(cookie);
  const change = async () => {
    const form = new FormData();
    form.append('caption', 'New');
    return (await call('PATCH', `/api/posts/${id}`, { cookie, form })).status;
  };
  await Post.updateOne({ _id: id }, { status: 'publishing' });
  assert.equal(await change(), 409);
  assert.equal((await call('DELETE', `/api/posts/${id}`, { cookie })).status, 409);
  await runAt(11);
  assert.equal((await read(cookie, id)).status, 'published');
  assert.equal(await change(), 409);
});

test('planned posts from before publishing existed are still sent', async () => {
  const cookie = await ready();
  const id = await plan(cookie);
  await Post.updateOne({ _id: id }, { $unset: { deliveries: 1, nextRunAt: 1 } });
  await runAt(11);
  assert.equal((await read(cookie, id)).status, 'published');
});

test('images Instagram would refuse are caught while planning', async () => {
  const cookie = await ready();
  for (const [size, message] of [[[2000, 500], /1.91:1/], [[500, 1000], /4:5/], [[200, 200], /320/]]) {
    const form = new FormData();
    form.append('status', 'planned');
    form.append('channels', '["instagram"]');
    form.append('scheduledAt', new Date(Date.now() + MINUTE).toISOString());
    form.append('media', new Blob([await image(...size)]), 'a.png');
    const res = await call('POST', '/api/posts', { cookie, form });
    assert.equal(res.status, 400);
    assert.match(res.data.message, message);
  }
});
