// Calls to Meta's Graph API, which publishes to Facebook Pages and Instagram.
// https://developers.facebook.com/docs/graph-api
const crypto = require('crypto');
const fs = require('fs');

const VERSION = 'v27.0';
const CALL_MS = 30 * 1000;
const UPLOAD_MS = 10 * 60 * 1000;
const SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'instagram_basic',
  'instagram_content_publish',
];

// kind says what to do next:
//   temporary  Meta asked us to wait and try again
//   reconnect  the login has ended or was removed
//   unknown    no clear answer, so the request may or may not have worked
//   permanent  Meta refused it, and trying again won't help
class MetaError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

const kindOf = ({ code }) => {
  if (code === 190 || code === 102) return 'reconnect';
  if ([1, 2, 4, 17, 32, 341, 613].includes(code)) return 'temporary';
  return 'permanent';
};

module.exports = function createMeta({
  appId,
  appSecret,
  configId,
  graphUrl = 'https://graph.facebook.com',
  videoUrl = 'https://graph-video.facebook.com',
  dialogUrl = 'https://www.facebook.com',
}) {
  const call = async (method, path, { token, params = {}, file, host = graphUrl } = {}) => {
    const values = { ...params };
    if (token) {
      values.access_token = token;
      // Proves that the call comes from our server and not from someone who copied the token
      values.appsecret_proof = crypto.createHmac('sha256', appSecret).update(token).digest('hex');
    }
    const url = new URL(`${host}/${VERSION}/${path}`);
    let body;
    if (method === 'GET') {
      url.search = new URLSearchParams(values);
    } else if (file) {
      body = new FormData();
      Object.entries(values).forEach(([key, value]) => body.append(key, value));
      // Reads from disk while sending, so a large video doesn't fill the server's memory
      body.append('source', await fs.openAsBlob(file.path, { type: file.mime }), file.name);
    } else {
      body = new URLSearchParams(values);
    }

    let data;
    let response;
    try {
      response = await fetch(url, { method, body, signal: AbortSignal.timeout(file ? UPLOAD_MS : CALL_MS) });
      data = await response.json();
    } catch (error) {
      throw new MetaError('unknown', 'Facebook didn\'t respond');
    }
    if (data && data.error) {
      throw new MetaError(kindOf(data.error), data.error.error_user_msg || data.error.message || 'Facebook refused the request');
    }
    // Everything we send creates something, so an answer without an ID is not a success
    if (!response.ok || !data || (method === 'POST' && !data.id)) {
      throw new MetaError('unknown', 'Facebook gave an answer we couldn\'t read');
    }
    return data;
  };

  return {
    configured: Boolean(appId && appSecret),

    loginUrl: ({ redirectUri, state }) => {
      const params = { client_id: appId, redirect_uri: redirectUri, state, response_type: 'code' };
      // "Facebook Login for Business" apps keep their permissions in a saved configuration
      if (configId) params.config_id = configId;
      else params.scope = SCOPES.join(',');
      return `${dialogUrl}/${VERSION}/dialog/oauth?${new URLSearchParams(params)}`;
    },

    // Turns the code from a Facebook login into the Pages this person can post to
    getPages: async ({ code, redirectUri }) => {
      const app = { client_id: appId, client_secret: appSecret };
      const short = await call('GET', 'oauth/access_token', { params: { ...app, redirect_uri: redirectUri, code } });
      // Page tokens only last if they come from a long-lived user token
      const long = await call('GET', 'oauth/access_token', {
        params: { ...app, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token },
      });
      const pages = [];
      let after;
      do {
        const params = {
          fields: 'id,name,access_token,tasks,instagram_business_account{id,username}',
          limit: 100,
          ...(after && { after }),
        };
        const result = await call('GET', 'me/accounts', { token: long.access_token, params });
        pages.push(...result.data);
        after = result.paging && result.paging.next && result.paging.cursors && result.paging.cursors.after;
      } while (after && pages.length < 500);
      return pages.filter((page) => page.access_token && (!page.tasks || page.tasks.includes('CREATE_CONTENT')));
    },

    postText: (token, pageId, message) => call('POST', `${pageId}/feed`, { token, params: { message } }),

    postPhoto: (token, pageId, file, caption) => (
      call('POST', `${pageId}/photos`, { token, file, params: { caption } })
    ),

    // Uploads a photo without showing it, ready for a post with several photos
    uploadPhoto: (token, pageId, file) => (
      call('POST', `${pageId}/photos`, { token, file, params: { published: 'false' } })
    ),

    postPhotos: (token, pageId, photoIds, message) => {
      const params = { message };
      photoIds.forEach((id, index) => {
        params[`attached_media[${index}]`] = JSON.stringify({ media_fbid: id });
      });
      return call('POST', `${pageId}/feed`, { token, params });
    },

    postVideo: (token, pageId, file, description) => (
      call('POST', `${pageId}/videos`, { token, file, host: videoUrl, params: { description } })
    ),

    // Instagram publishes in two steps: prepare a container, then publish it once it's ready
    createContainer: (token, accountId, params) => call('POST', `${accountId}/media`, { token, params }),
    containerStatus: async (token, id) => (
      (await call('GET', id, { token, params: { fields: 'status_code' } })).status_code
    ),
    publishContainer: (token, accountId, id) => (
      call('POST', `${accountId}/media_publish`, { token, params: { creation_id: id } })
    ),
    permalink: async (token, id) => (await call('GET', id, { token, params: { fields: 'permalink' } })).permalink,
    recentPosts: async (token, accountId) => (
      (await call('GET', `${accountId}/media`, { token, params: { fields: 'id,caption,permalink,timestamp', limit: 50 } })).data
    ),
  };
};

module.exports.MetaError = MetaError;
