<div align="center">

# Social Fusion Hub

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

The goal of Social Fusion Hub is a dual-purpose platform: businesses create and manage ad campaigns aimed at university students, and students use it for academic and social activities.

**Current state:** this is an early prototype. Account sign-up and login work end to end. Logged-in users can also upload a video tagged with social channels, but it is not published to those channels yet. The publishing calendar is an interface prototype that does not save data. See [Project status](#project-status) for details.

It's a full-stack app: a **React** frontend talking to a **Node.js / Express** API backed by **MongoDB**.

## Screenshots

| Publish: channels and content calendar | Create: video preview and channel picker |
|---|---|
| ![Publish page with channels and content calendar](docs/screenshots/publish.png) | ![Create page with video selection](docs/screenshots/create.png) |

<p align="center">
  <img src="docs/screenshots/login.png" alt="Login page" width="600">
  <br><em>Login</em>
</p>

## Project status

### Working

- **Account sign-up and login**, with passwords hashed using bcrypt and a JSON Web Token (JWT) issued at login
- **Video uploads**: preview a video, select channels, add a description and upload it. Requires login; videos up to 200 MB are stored on the server
- **Environment-based configuration** for server secrets, with a template in `server/.env.example`

### Partly built

- **Publishing to channels**: uploads are tagged with the selected channels, but are not sent to them yet.
- **Content calendar**: you can add events, but they are not saved and disappear on refresh.
- **Social login**: the server has Passport.js routes for Facebook, Google, Twitter/X and LinkedIn, enabled when their keys are set. The app is not connected to them yet, and they do not create user accounts.
- **Forgot password**: the page exists, but no reset email is sent.
- **User profile and sign out**: the menu exists, but changes are not saved and sign out does not end the session.

### Known limitations

- Uploading requires login, but the app pages themselves can be opened without it. Run this project locally only.
- The frontend expects the API at `http://localhost:5000`.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, React Router, Axios, React Big Calendar, Create React App |
| Backend | Node.js, Express, Passport.js, Multer, express-session |
| Database | MongoDB with Mongoose |
| Security | bcrypt password hashing, JWT, environment variables via dotenv |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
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

Open `server/.env` and set at least `JWT_SECRET`, `SESSION_SECRET` and `MONGODB_URI`. Social login keys are optional.

### 4. Run it

```bash
# Terminal 1: API on http://localhost:5000
cd server && node server.js

# Terminal 2: React app on http://localhost:3000
npm start
```

## API endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/register` | Create an account (`username`, `password`) |
| POST | `/login` | Log in and receive a JWT |
| POST | `/api/upload` | Upload a video (`videoFile`) with `selectedChannels` (JSON array) and an optional `description`. Requires an `Authorization: Bearer <token>` header |
| GET | `/auth/{facebook,google,twitter,linkedin}` | Start social login. Available only for providers with keys set; not connected to the app yet |

## Project structure

```
social-fusion-hub/
├── public/              # Static assets
├── src/                 # React app
│   ├── App.js           # Routes
│   ├── Login.js         # Login page
│   ├── CreateNewAcc.js  # Sign-up page
│   ├── ForgotPassword.js
│   ├── Homepage.js      # Channels and content calendar
│   └── Create.js        # Video upload and channel selection
├── server/
│   ├── server.js        # Express API, auth and uploads
│   └── .env.example     # Environment variable template
└── docs/                # Wireframes and screenshots
```

## Design

The UI started from wireframes for the key screens:

- [Login page wireframe](docs/login-wireframe.pdf)
- [Sign-up page wireframe](docs/signup-wireframe.pdf)

## Roadmap

- [x] Connect the Create page to the upload API
- [x] Require login for uploads
- [ ] Require login for app pages
- [ ] Save calendar events
- [ ] Connect social login to user accounts
- [ ] Send password reset emails
- [ ] Publish uploaded videos directly to each selected channel
- [ ] Business ad campaigns
- [ ] Business dashboard for campaign performance
- [ ] Student groups and event listings
- [ ] Deploy a live demo

## Author

**Stanley Mutinda** · Automation and full-stack builder based in Nairobi, Kenya
[LinkedIn](https://linkedin.com/in/stanley-mutindas) · mutindastanley5@gmail.com

## License

Released under the [Apache 2.0 License](LICENSE).
