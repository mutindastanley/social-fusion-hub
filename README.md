<div align="center">

<img src="public/logo.svg" alt="" width="80">

# Velquista

**An early-stage platform being built to help local businesses reach university students, and students connect and share.**

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Auth](https://img.shields.io/badge/Auth-JWT-orange)
![Status](https://img.shields.io/badge/status-early%20prototype-yellow)
![License](https://img.shields.io/badge/license-Apache%202.0-blue)

</div>

---

## Overview

The goal of Velquista is a dual-purpose platform: businesses create and manage ad campaigns aimed at university students, and students use it for academic and social activities.

**Current state:** businesses can create an account, write posts with images or a video, and plan them on a saved calendar. The app can send them to a Facebook Page and Instagram, but this has only been tested against a stand-in for Meta, not with real accounts. Student features come in a later release. See [Project status](#project-status) for details.

It's a full-stack app: a **React** frontend talking to a **Node.js / Express** API backed by **MongoDB**.

## Screenshots

![Home page on a computer](docs/screenshots/home.jpg)

| Log in | Create a post | Calendar |
|---|---|---|
| ![Login page](docs/screenshots/login.jpg) | ![Create post page](docs/screenshots/create.jpg) | ![Calendar page](docs/screenshots/calendar.jpg) |

## Project status

### Working

- **Business accounts**: sign up, log in, sign out and edit the profile. App pages require login, and sessions are kept in a cookie that page scripts cannot read
- **Profile picture and bio**: add, change or remove a picture (cropped to a small square) and write a bio of up to 160 characters
- **Styles**: choose Bright board, Night studio or Magazine in Profile. The choice is saved with the account
- **Posts**: a caption, an optional caption per channel, up to 4 images or one video (200 MB each), saved as a draft or planned for a date and time
- **Calendar**: week and month views, saved in the database and shown in the business's time zone
- **Channels**: connect a Facebook Page and its linked Instagram account. Access tokens are stored encrypted
- **Publishing**: planned posts are sent at their time, with retries, clear errors and protection against sending twice. Needs a Meta app: see [the setup guide](docs/meta-setup.md)
- **Checks before planning**: for example, Instagram posts need an image or video and a caption of 2,200 characters at most

### Not built yet

- **Password reset**: the page explains that reset emails are not available yet.
- **Social login**: the server has Passport.js routes, enabled when their keys are set, but they do not create accounts and the app does not link to them.
- **Student community, campaigns and analytics**: planned for later releases.

### Known limitations

- Instagram posts can only be sent once the app is online, because Instagram collects media from a public address.
- Media is stored on the server's own disk. Move it to file storage before hosting on a service that clears its disk.
- Run this project locally only until password reset and media storage are in place.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, React Router, Moment Timezone, Create React App |
| Backend | Node.js, Express, Passport.js, Multer, express-session |
| Database | MongoDB with Mongoose |
| Security | bcrypt password hashing, JWT in an HttpOnly cookie, login rate limiting, environment variables via dotenv |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 20 or newer
- [MongoDB](https://www.mongodb.com/try/download/community) running locally, or a MongoDB Atlas connection string

### 1. Clone the repo

```bash
git clone https://github.com/mutindastanley/social-fusion-hub.git
cd social-fusion-hub
```

### 2. Install dependencies

```bash
npm install            # frontend
cd server && npm install && cd ..   # backend
```

### 3. Set up environment variables

```bash
cp server/.env.example server/.env
```

Open `server/.env` and set at least `JWT_SECRET`, `SESSION_SECRET` and `MONGODB_URI`. Social login keys are optional. To publish to Facebook and Instagram, follow [the setup guide](docs/meta-setup.md).

### 4. Run it

```bash
# Terminal 1: API on http://localhost:5000
cd server && node server.js

# Terminal 2: React app on http://localhost:3000
npm start
```

Open http://localhost:3000. The React app passes `/api` requests to the API on port 5000.

To run everything from one address, build the site with `npm run build`, then start the server with `NODE_ENV=production`. This mode needs HTTPS for login to work.

### 5. Run the tests

```bash
npm test                 # frontend
npm --prefix server test # API, uses a temporary database on local MongoDB
```

## API endpoints

All of these except sign-up, login and logout require a logged-in session.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create a business account (`email`, `password`, `businessName`, `timezone`) |
| POST | `/api/auth/login` | Log in (`email`, `password`) |
| POST | `/api/auth/logout` | Sign out |
| GET, PATCH | `/api/me` | Read or update the profile |
| GET, PUT, DELETE | `/api/me/picture` | Read, replace or remove the profile picture |
| GET, POST | `/api/posts` | List posts, or create one |
| GET, PATCH, DELETE | `/api/posts/:id` | Read, update or delete a post |
| GET | `/api/posts/:id/media/:index` | Read a post's image or video |
| GET | `/api/channels` | List connected channels |
| POST | `/api/channels/meta/start` | Get the Facebook login address |
| POST | `/api/channels/meta/page` | Choose a Page when there are several |
| DELETE | `/api/channels/:channel` | Disconnect a channel |

## Project structure

```
social-fusion-hub/
├── public/              # Static assets
├── src/                 # React app
│   ├── App.js           # Routes
│   ├── AuthContext.js   # Session and login checks
│   ├── components/      # Shared interface parts
│   ├── pages/           # One file per screen
│   └── styles.css
├── server/
│   ├── server.js        # Starts the API
│   ├── app.js           # Express app
│   ├── auth.js          # Accounts and profile
│   ├── picture.js       # Profile picture
│   ├── posts.js         # Posts and media
│   ├── fileType.js      # Checks what an uploaded file really is
│   ├── channels.js      # Connecting Facebook and Instagram
│   ├── meta.js          # Calls to Meta's Graph API
│   ├── publisher.js     # Sends planned posts at their time
│   ├── secrets.js       # Token encryption and signed media links
│   ├── models.js        # Database models
│   ├── socialLogin.js   # Social login routes (not used yet)
│   ├── test/            # API tests
│   └── .env.example     # Environment variable template
└── docs/                # Wireframes and screenshots
```

## Design

The UI started from wireframes for the key screens:

- [Login page wireframe](docs/login-wireframe.pdf)
- [Sign-up page wireframe](docs/signup-wireframe.pdf)

## Roadmap

**Release 1: publishing hub for businesses**

- [x] Accounts, profile and login-protected pages
- [x] Create, edit and plan posts
- [x] Saved calendar
- [x] Connect Facebook Pages and Instagram
- [x] Publish planned posts on time, with retries and clear errors
- [ ] Test with a real Page and Instagram account
- [ ] Password reset emails
- [ ] Hosted media storage and a live demo

**Later releases**

- [ ] Student groups, events and resources
- [ ] Business campaigns, performance reports and caption suggestions

## Author

**Stanley Mutinda** · Automation and full-stack builder based in Nairobi, Kenya
[LinkedIn](https://linkedin.com/in/stanley-mutindas) · mutindastanley5@gmail.com

## License

Released under the [Apache 2.0 License](LICENSE).
