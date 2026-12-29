


<div align="center">


# 🎯 JobMatch AI Server

### The backend engine for JobMatch — jobs, profiles, applications, interviews, AI workflows & notifications.

<p>
  <img alt="Status" src="https://img.shields.io/badge/Status-Active%20Development-6E56CF?style=for-the-badge" />
  <img alt="Node" src="https://img.shields.io/badge/Node-26.x-339933?style=for-the-badge&logo=node.js&logoColor=white" />
  <img alt="Express" src="https://img.shields.io/badge/Express.js-API-000000?style=for-the-badge&logo=express&logoColor=white" />
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white" />
  <img alt="Firebase Admin" src="https://img.shields.io/badge/Firebase%20Admin-Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=000" />
  <img alt="Gemini" src="https://img.shields.io/badge/Gemini-AI-4285F4?style=for-the-badge&logo=google&logoColor=white" />
  <img alt="Vercel" src="https://img.shields.io/badge/Deploy-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" />
</p>

<p>
  <a href="#-project-overview">Overview</a> •
  <a href="#-system-architecture">Architecture</a> •
  <a href="#-api-documentation">API</a> •
  <a href="#installation--setup">Setup</a> •
  <a href="#-deployment">Deploy</a>
</p>

</div>

---
## Live Link: https://jobmatch-ai-rust.vercel.app/

## 🚀 Project Overview

**JobMatch AI Server** is the backend service that powers the JobMatch web application. It provides a single API layer for:
- job posting and browsing
- candidate profiles and resume processing
- applications + recruiter hiring pipeline
- interview scheduling (Jitsi)
- tasks + submissions
- AI features (Gemini) such as communication tests, skill gap suggestions, and guided assistance
- notifications (stored in MongoDB + optional Firebase Realtime push)

### 🎯 Purpose of the backend
- Centralize business logic (jobs, applicants, interviews, tasks)
- Provide a consistent API contract for the Next.js frontend
- Securely handle secrets (Gemini API key, DB access)

### ✅ Key goals
- Beginner-friendly API responses (`success`, `message`, `data`)
- Clear feature modules (routes/controllers/services)
- Serverless‑friendly MongoDB caching (Vercel compatible)

---

## 🧠 System Architecture

### 🧩 How the backend works (simple)
1. **Client (Next.js)** sends API requests (JSON or multipart/form-data).
2. **Express server** routes requests to the correct module.
3. Data is read/written in **MongoDB**.
4. For AI features, the server calls **Gemini** (server-side only).
5. Notifications may be stored in MongoDB and optionally pushed to Firebase Realtime DB.

### 🔁 Client → Server → DB → AI flow

```mermaid
flowchart LR
  A[Next.js Client] -->|HTTP JSON/FormData| B[Express API]
  B --> C[(MongoDB Atlas)]
  B -->|AI tasks| D[Gemini API]
  B -->|Optional realtime| E[Firebase Realtime DB]
  C --> B --> A
```

### 🧱 Entry points
- Local server entry: `index.js`
- Serverless entry (Vercel): `api/index.js` + `vercel.json`
- Express application: `server/app.js` (`api/index.js` lazy-loads it and reports
  a readable JSON error if the bundle ever fails to load, instead of Vercel's
  `FUNCTION_INVOCATION_FAILED`)

---

## ✨ Core Features

### 🔐 Authentication (JWT)
The frontend uses **Firebase Authentication** for email/password, Google, and GitHub credentials. It exchanges a Firebase ID token with `/api/auth/firebase`; this API issues the app JWT used by existing protected routes.

#### Migrating existing email/password users
Existing MongoDB bcrypt passwords can be imported into Firebase Auth without asking users to choose a new password. Configure `FIREBASE_SERVICE_ACCOUNT_JSON` as a backend-only secret for the matching Firebase project, then run a dry run followed by the apply command:

```bash
npm run migrate:firebase-auth
npm run migrate:firebase-auth -- --apply
```

Back up MongoDB and Firebase Auth before applying. The tool preserves the app's stable `firebaseUid`, links imported Firebase UIDs to MongoDB profiles, and reports identity conflicts without overwriting Firebase users. Resolve any reported conflicts before considering the migration complete.

Apply the migration while the old frontend is still supported; imported bcrypt hashes remain in MongoDB during cutover. After deploying and verifying the Firebase frontend, set `ALLOW_LEGACY_PASSWORD_AUTH=false` on the backend, then run:

```bash
npm run migrate:firebase-auth -- --finalize
```

Finalization removes the remaining MongoDB password hashes only if every legacy password account is linked to a matching Firebase user. It stops and reports conflicts otherwise.

### 💼 Job posting & management
- Create jobs (starts as `pending`)
- Admin endpoints to approve/reject/delete
- Save/unsave jobs
- Apply to jobs (creates application + timeline)

### 👤 Candidate profile handling
- Sync user after login (`/api/auth/sync-user`)
- Get/update profile (`/api/auth/profile/:uid`)
- Profile completion calculation

### 🤖 AI-based features (Gemini)
- Communication test sessions (question generation + evaluation)
- Skill gap analysis (match score + missing skills + learning suggestions)
- Read‑only support chatbot (Gemini + internal knowledge base)

### 🔎 Search & filtering (current + extendable)
Job listing and recruiter views are designed to be filterable; modules are separated so filters can be added safely.

---

## 🛠️ Tech Stack

| Category | Technology |
|---|---|
| Runtime | Node.js 26.x |
| Framework | Express.js |
| Database | MongoDB (Atlas) |
| Auth | Firebase Admin (verify Firebase ID tokens) |
| AI | `@google/generative-ai` (Gemini) |
| File upload | `multer` (memory storage) |
| Resume parsing and OCR | `pdf-parse`, `mammoth`, `tesseract.js` (local English data) |
| Deploy | Vercel (serverless) |

---

## 📡 API Documentation

### 🌐 Base URLs
- Local: `http://localhost:5001`
- Health: `GET /health`

### ✅ Response shape (typical)
Most endpoints follow:
```json
{ "success": true, "message": "...", "data": {} }
```



### 🧾 Sample Requests & Responses

#### 1) Sync a user after Firebase login
**POST** `/api/auth/sync-user`
```json
{
  "uid": "firebase_uid_123",
  "email": "user@example.com",
  "displayName": "Alex Candidate",
  "provider": "password",
  "photoURL": "",
  "role": "candidate"
}
```

**Response**
```json
{
  "success": true,
  "message": "User synced successfully",
  "upsertedId": null
}
```

---

#### 2) Apply to a job
**POST** `/api/jobs/<jobId>/apply`
```json
{
  "uid": "firebase_uid_123",
  "email": "user@example.com",
  "jobTitle": "Frontend Developer",
  "company": "Acme Inc",
  "location": "Remote"
}
```

**Response**
```json
{
  "success": true,
  "message": "Application submitted",
  "id": "664f0a0b1d2c3e4f5a6b7c8d"
}
```

---

#### 3) Ask the chatbot (requires token)
**POST** `/api/chatbot/ask`

Headers:
```http
Authorization: Bearer <firebase_id_token>
Content-Type: application/json
```

Body:
```json
{ "prompt": "Where can I see my saved jobs?" }
```

**Response**
```json
{
  "success": true,
  "assistant": "You can view saved jobs from your dashboard under Saved Jobs. Open the Saved Jobs page to see your saved list and remove any you no longer want."
}
```

---

#### 4) Preview resume details for profile import (requires token)
**POST** `/api/resume/upload`

Send `multipart/form-data` with a `resume` file and `profileImport=true`. Supported formats are PDF, DOCX, and TXT (maximum 4 MiB). Searchable PDF text is extracted directly; scanned PDFs use local English OCR for up to two scanned pages per upload. Legacy DOC files are not supported.

Resume extraction uses deterministic local parsing and OCR; it does not call an AI API or send resume content to an external OCR service. It returns recognized profile fields for review without saving the resume or changing the profile. Results can be partial for unusual layouts or when scanned pages exceed the two-page OCR cap; the client applies selected values to the profile draft, which is persisted only when the user saves the profile.

---

## 🔐 Authentication & Security

### 🔑 Token handling
- Clients authenticate with Firebase and send the **Firebase ID Token** to the backend.
- Protected routes verify the token using Firebase Admin and attach:
```js
req.user = { uid, email, role }
```

### 🛡️ Security rules followed
- **Gemini is never called from the frontend** (server-only).
- User context for AI features is built server-side from MongoDB.
- Inputs are validated in multiple routes (IDs, required fields, basic sanitization).

### ⚠️ Recommended improvements (roadmap-ready)
To make the server more production‑secure, consider:
- Add token verification to more routes (jobs/applications/tasks) instead of trusting a `uid` in body/params.
- Add rate limiting (especially for AI endpoints).
- Add schema validation per route.

---

<a id="installation--setup"></a>
## ⚙️ Installation & Setup

### ✅ Prerequisites
- Node.js **26.x**
- MongoDB URI (Atlas recommended)
- Firebase Admin configured in backend services
- (Optional) Gemini API key for AI features

### 1) Install dependencies
```bash
cd JobMatch-AI-Server
npm ci
```

### 2) Configure environment variables
Create `.env` from the example:
```bash
cp .env.example .env
```

**.env example**
```env
MONGODB_URI=
MONGO_DB_NAME=skillmatchai
JWT_SECRET=
JWT_EXPIRES_IN=7d
# Optional for other AI-assisted features; resume extraction does not use it.
GEMINI_API_KEY=
# Optional Google and GitHub sign-in configuration (same project as frontend)
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
PORT=5001
```

### 3) Start the server
```bash
npm start
```

Server runs on: `http://localhost:5001`

If startup reports that the port is already in use, stop the existing backend process before starting the updated server. The failed process exits with an explicit error instead of appearing to start while an older server continues handling requests.

---

## ▶️ Usage Guide

### 🧭 Common workflow (happy path)
1. Frontend signs in with Firebase.
2. Frontend calls `POST /api/auth/sync-user` to upsert the user profile.
3. Candidate browses jobs: `GET /api/jobs`.
4. Candidate completes verification if required:
   - Skill test: `/api/skill-test/*`
   - Communication verification: `/api/verification/communication/*`
5. Before applying, frontend may call `POST /api/jobs/:jobId/pre-apply-check`.
6. Candidate applies: `POST /api/jobs/:jobId/apply`.
7. Recruiter reviews applications and updates status.
8. Recruiter schedules an interview (Jitsi): `POST /api/interviews/schedule` (protected).

---

## 📂 Project Structure

```text
JobMatch-AI-Server/
├─ api/                      # Vercel serverless entry
│  └─ index.js
├─ config/                   # env + DB utilities
│  ├─ db.js
│  ├─ env.js
│  └─ systemKnowledge.json   # Chatbot knowledge base
├─ controllers/              # Route handlers (business logic)
├─ middleware/               # Auth + role gates
├─ models/                   # Collection/schema references
├─ routes/                   # Express routers (feature modules)
├─ services/                 # Gemini, Firebase, parsing, helpers
├─ .env.example
├─ index.js                  # Local dev entry
├─ vercel.json               # Vercel routing config
└─ package.json
```

---

## 🧪 Testing

### Option A) Postman / Insomnia
- Start with `GET /health`
- Then test a feature module (jobs, profiles, skill test)

### Option B) cURL quick tests
```bash
curl http://localhost:5001/health
```

```bash
curl -X POST http://localhost:5001/api/auth/sync-user \
  -H "Content-Type: application/json" \
  -d "{\"uid\":\"test_uid\",\"email\":\"test@example.com\"}"
```

---

## 🚀 Deployment

### ✅ Deploy to Vercel (recommended)
This backend is Vercel-ready:
- `vercel.json` rewrites `/`, `/health`, and `/api/*` to the serverless entry `api/index.js`. That file is a thin bootstrap that lazy-loads the Express app in `server/app.js`; if the app fails to load it responds with a JSON diagnostic instead of `FUNCTION_INVOCATION_FAILED`. The root `index.js` remains the local development entry point and imports `server/app.js` directly.

Steps:
1. Create a Vercel project from the backend Git repository and set its Root Directory to `./` (the repository root).
2. Leave the Output Directory unset. The project uses the Node.js `26.x` runtime and `npm run build`; Vercel installs dependencies from `package-lock.json`.
3. Add `MONGODB_URI` and `JWT_SECRET` to the Vercel project's Environment Variables for every environment you will deploy (Preview and Production). `MONGO_DB_NAME` is optional and defaults to `skillmatchai`. Add `GEMINI_API_KEY` as needed. For Google and GitHub sign-in, add `NEXT_PUBLIC_FIREBASE_API_KEY` and `NEXT_PUBLIC_FIREBASE_PROJECT_ID` to both the backend and frontend Vercel projects. Enable both providers in Firebase Authentication and authorize the frontend domains. Do not upload or commit your local `.env`; Vercel injects configured values at runtime.
4. Resume uploads are capped at 4 MiB to stay below Vercel's default 4.5 MB request-body limit. No large-request-body option is required for supported resume uploads.
5. Deploy and set the frontend project's `NEXT_PUBLIC_API_BASE_URL` to this backend project's Vercel origin. Smoke-test both resume flows with searchable and scanned PDF, DOCX, and TXT files under 4 MiB. Scanned PDF OCR is English-only and processes at most two scanned pages per upload.

Vercel's Node.js function instances are ephemeral. The API's in-memory rate-limit counters are per instance, not shared across all instances; use Vercel Firewall rate limiting or a shared store if a globally consistent limit is required.

### 🌍 Cross-origin API access
The API allows browser requests from any origin and accepts `Authorization` and `Content-Type` headers. Public routes are available without an API key. Protected endpoints continue to require the existing user JWT, role, and ownership permissions. `/` and `/health` remain public.

---

## ⚠️ Error Handling

### Common error responses

| Status | When it happens | Example response |
|---:|---|---|
| 400 | Invalid payload / missing fields | `{ "success": false, "message": "..." }` |
| 401 | Missing/invalid user token | `{ "success": false, "message": "Unauthorized" }` |
| 403 | Role/ownership restriction | `{ "success": false, "message": "Access denied" }` |
| 404 | Route or resource not found | `{ "success": false, "message": "Route not found" }` |
| 500 | Server misconfig or unexpected error | `{ "success": false, "message": "Internal server error" }` |

---

## 🔮 Future Improvements

- Protect more routes with token verification (not only interviews/chatbot)
- Add rate limiting for AI endpoints
- Add structured request validation per route
- Add Swagger/OpenAPI generation for the API tables
- Add unit + integration tests (e.g., supertest)
- Improve recruiter ownership checks for task submissions

---

## 👨‍💻 Author & Credits

- **Author:** Your Name
- **Project:** JobMatch AI Server
- **Credits:** Express, MongoDB, Firebase Admin, Gemini SDK, and open-source community


