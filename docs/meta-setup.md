# Connect the app to Facebook and Instagram

You need a Facebook account and a Facebook Page you manage. For Instagram, you also need an Instagram professional account (business or creator) linked to that Page.

Meta changes its dashboard often, so names on screen may differ slightly from the ones below.

## 1. Create the Meta app

1. Go to [developers.facebook.com](https://developers.facebook.com) and log in.
2. Create an app for a business that manages Pages and Instagram.
3. Add **Facebook Login** and the Instagram API that works through Facebook Login.
4. Make sure the app can ask for these permissions:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
   - `instagram_basic`
   - `instagram_content_publish`
5. In the Facebook Login settings, add this address to **Valid OAuth Redirect URIs**, if the dashboard asks for it:

   ```
   http://localhost:5000/api/channels/meta/callback
   ```

## 2. Add the keys to the server

Open `server/.env` on your computer and add the values from **App settings > Basic**:

```
META_APP_ID=your app ID
META_APP_SECRET=your app secret
```

Never share the app secret or commit it to GitHub. `server/.env` is already ignored by Git.

If your app uses **Facebook Login for Business**, create a login configuration with the permissions above and add its ID as `META_CONFIG_ID`.

Restart the server after changing this file.

## 3. Send a Facebook test post

1. Log in to the app at http://localhost:3000.
2. Go to **Profile > Channels > Connect with Facebook** and allow access to your Page.
3. Create a post for a few minutes from now and leave the server running.

While the Meta app is in development mode, only people with a role on it can connect, and only they can see the posts. Meta's App Review is needed before real customers can use it.

## 4. Send an Instagram test post

Instagram collects images and videos from a public web address, so this step only works once the app is online:

1. Host the app at an `https` address, with the site built (`npm run build`) and `NODE_ENV=production`.
2. Set `PUBLIC_URL` to that address, for example `https://your-app.example.com`.
3. Add `https://your-app.example.com/api/channels/meta/callback` to the redirect addresses in the Meta app.

If the host puts the app to sleep when it is idle, have a free monitor open `/api/health` every few minutes. Posts are only sent while the server is awake.

## How sending works

- The server looks for due posts every 15 seconds.
- If Meta is busy, it tries again after 1, 5 and 15 minutes, then shows the reason.
- If the server was off for more than an hour after the planned time, the post is not sent late. It is marked "Not sent".
- If Facebook's answer is lost, the post is not sent again automatically, because it may already be live.
- Changing `JWT_SECRET` signs everyone out, and every business has to connect its channels again.
