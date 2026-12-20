<div align="center">

# Social Fusion Hub

**One platform where local businesses reach university students, and students connect, share and stay in the loop.**

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Auth](https://img.shields.io/badge/Auth-JWT%20%2B%20OAuth-orange)
![Status](https://img.shields.io/badge/status-in%20development-yellow)
![License](https://img.shields.io/badge/license-Apache%202.0-blue)

</div>

---

## Overview

Social Fusion Hub is a dual-purpose digital platform. Businesses use it to create and manage ad campaigns aimed at university students, and students use it to engage in academic and social activities.

It's a full-stack app: a **React** frontend talking to a **Node.js / Express** API backed by **MongoDB**.

## Screenshots

| Publish: channels and content calendar | Create: multi-channel video upload |
|---|---|
| ![Publish page with channels and content calendar](docs/screenshots/publish.png) | ![Create page with video upload](docs/screenshots/create.png) |

<p align="center">
  <img src="docs/screenshots/login.png" alt="Login page" width="600">
  <br><em>Login</em>
</p>

## Features

- **Account sign-up and login** with passwords hashed using bcrypt and sessions secured with JSON Web Tokens (JWT)
- **Social login** with Facebook, Google, Twitter/X and LinkedIn via Passport.js (each provider switches on when its keys are set)
- **Forgot password** and **create account** flows
- **Multi-channel video uploads**: upload a video once and tag the social channels it should go to
- **Content creation page** for building posts and campaigns
- **Environment-based configuration**: no secrets in the code

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, React Router, Axios, React Big Calendar, Create React App (with CRACO) |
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
| POST | `/api/upload` | Upload a video (`videoFile`) with `selectedChannels` |
| GET | `/auth/{facebook,google,twitter,linkedin}` | Start social login |

## Project structure

```
social-fusion-hub/
├── public/              # Static assets
├── src/                 # React app
│   ├── App.js           # Routes
│   ├── Login.js         # Login page
│   ├── CreateNewAcc.js  # Sign-up page
│   ├── ForgotPassword.js
│   ├── Homepage.js      # Main feed
│   └── Create.js        # Content and campaign creation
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

- [ ] Publish uploaded videos directly to each selected channel
- [ ] Business dashboard for campaign performance
- [ ] Student groups and event listings
- [ ] Deploy a live demo

## Author

**Stanley Mutinda** · Automation and full-stack builder based in Nairobi, Kenya
[LinkedIn](https://linkedin.com/in/stanley-mutindas) · mutindastanley5@gmail.com

## License

Released under the [Apache 2.0 License](LICENSE).
