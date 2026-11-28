# Deployment Readiness Guide

Use this guide before deploying changes to the frontend and backend as separate Vercel projects. It records repository checks, required host configuration, and deployment-specific limitations.

## Current deployment layout

- **Frontend:** Next.js 16 / React 19 in the `JobMatch-AI` Git repository.
- **Backend:** Express API in the separate `JobMatch-AI-Server` Git repository. The frontend reads the backend origin from `NEXT_PUBLIC_API_BASE_URL` at build time.
- **Project roots:** each Vercel project uses its repository root; the repositories are separate Git repositories, not a single monorepo.
- **Branches:** the frontend worktree is on `main`; the backend worktree is on `refector/vercel-deployment-prep`. The Vercel dashboard's selected production branches were not accessible during this audit; confirm each project points at the intended repository and branch.
- **API traffic:** browser calls made through the frontend use the Next.js `/api/*` rewrite. The frontend build-time `NEXT_PUBLIC_API_BASE_URL` chooses the rewrite destination. It defaults to `http://localhost:5001` in development and is **required in production** — the build fails with a clear error when it is missing.
- **Runtime:** both package manifests request Node.js `26.x`; local Node is `26.13.0`. Current Vercel documentation lists Node.js `26.x` as supported. Verify each project's setting matches.
- **Data and identity:** MongoDB is required for API data. JWT authentication, role checks, and route-specific ownership checks protect non-public operations. There is no API-key requirement. CORS permits cross-origin requests; CORS does not authorize protected operations.

This describes repository configuration, not a live inspection of Vercel project settings or a production deployment. Verify host settings and deployed behavior for every release.

## Current audit findings

**Readiness result: CONDITIONAL.** Both repositories pass local build and test checks, but the Vercel projects are not confirmed ready until required environment variables and the resume-upload body-size settings are configured and production smoke checks pass.

- Frontend checks passed on this worktree: `npm run lint`, `npm test` (9 files, 48 tests), and `npm run build`. The build used a temporary, non-secret backend URL override to validate compilation; it does not verify a live backend URL.
- Backend checks passed on this worktree: `npm run build` and `npm test` (25 tests). The backend build validates syntax and imports the Express app; tests do not verify a live MongoDB deployment.
- Both local runtimes are Node `26.13.0`; Vercel currently supports Node `26.x`.
- `NEXT_PUBLIC_API_BASE_URL` is mandatory at frontend production build time. The frontend README previously named a Render URL despite the selected two-project Vercel target; this has been corrected to use the backend project's Vercel origin.
- The backend accepts resume files up to 10 MiB, while Vercel defaults to a 4.5 MB request-body limit. Preserving the current upload behavior requires the 20 MiB request-body beta: enable Fluid Compute, select Performance (4 GB) memory on Pro/Enterprise, and set `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` in the desired Vercel environments. Without this host configuration, uploads above 4.5 MB can fail with 413 before Express receives them.
- Express rate limits use per-process memory and therefore are not globally shared across ephemeral Vercel instances. For a global limit, configure Vercel Firewall rate limiting or adopt a shared store; neither was configured in this repository.
- Backend `.gitignore` now excludes `.env*` while keeping `.env.example` trackable. The local backend `.env` was not read; no local secret values are included in this guide.
- No Vercel project is linked in either worktree, and no Vercel dashboard settings, production secrets, database access, or deployed URLs were inspected. Those remain manual pre-deployment checks.

## Before deploying a feature

### 1. Check the change

- Confirm both repositories are on the intended feature/deployment branch and inspect `git diff` and `git status`.
- For API changes, check request and response shapes, input validation, status codes, database behavior, and errors. Update frontend callers and docs when a contract changes.
- For protected operations, verify the route still requires the intended JWT, role, and ownership checks. Keep public reads public only when intended. Do not treat wildcard CORS as access control.
- For database changes, check existing data compatibility, indexes, and safe rollout/rollback behavior. Use disposable test records for write operations.
- Check that secrets, `.env` files, service-account files, local uploads, and build artifacts are not staged. Review the final staged diff before committing.

### 2. Check local configuration

- Use Node 26 and install from the lockfiles with `npm ci` in each repository.
- Frontend: set `NEXT_PUBLIC_API_BASE_URL=http://localhost:5001` locally; configure the Firebase client values if testing sign-in and `NEXT_PUBLIC_IMGBB_API_KEY` if testing uploads.
- Backend: set `MONGODB_URI` (or `MONGO_URI`), `MONGO_DB_NAME` as needed, and a local `JWT_SECRET`. Add optional AI/service credentials only when exercising those features.
- Keep server-only credentials such as `JWT_SECRET`, MongoDB credentials, Gemini, and payment secrets in the backend host environment. Frontend `NEXT_PUBLIC_*` values are delivered to browsers and must contain no private secrets.

### 3. Run repository checks

Run from each repository directory:

```bash
npm ci
npm run build
```

Frontend additional checks:

```bash
npm run lint
npm test
```

The backend has a `test` script and its `build` is a syntax/import smoke check. These local checks do not replace a production API smoke test after deployment. Resolve new lint/build/test failures; review existing warnings rather than assuming they are harmless.

### 4. Verify local frontend-to-backend behavior

Run the backend on port `5001` and the frontend on port `3000`, then check:

1. `GET http://localhost:5001/health` returns HTTP 200 JSON with `status: "ok"` and `db: "up"` after startup. This endpoint intentionally uses HTTP 200 while the database is connecting or degraded, so check the JSON fields rather than status code alone.
2. `GET http://localhost:5001/api/jobs` returns the expected JSON shape and job count.
3. `GET http://localhost:3000/api/jobs` returns the same JSON data through the Next.js rewrite.
4. The jobs page displays the expected count; malformed or failed API responses display an error rather than silently appearing as zero jobs.
5. Try an allowed public read without a token and a protected read/write without and with a valid token. Confirm the expected 401/403 and success behavior; verify role and ownership boundaries with test accounts.
6. For browser clients calling the backend directly, check CORS preflight and the actual request. The standard frontend proxy path should remain same-origin.

### 5. Verify host settings before deploying

**Vercel frontend project**

- Repository: frontend repository; Root Directory is its repository root. Do not enter a sibling folder.
- Runtime: Node.js `26.x`; Build Command `npm run build`; Install Command `npm ci`; leave Output Directory unset.
- Set `NEXT_PUBLIC_API_BASE_URL` to the backend Vercel project's origin (no `/api` suffix) for Production and any Preview environment using that API. The frontend build fails if it is missing in production; redeploy after changing it.
- Configure the required `NEXT_PUBLIC_FIREBASE_*` values for the environments where authentication is used. Add frontend Vercel domains to Firebase Authentication's authorized domains. Never put server secrets in `NEXT_PUBLIC_*`.

**Vercel backend project**

- Repository: backend repository; Root Directory is its repository root. Leave Output Directory unset.
- Runtime: Node.js `26.x`; Install Command `npm ci`; Build Command `npm run build`. The Vercel entry is `api/index.js`, a thin bootstrap that lazy-loads the Express app from `server/app.js`; `vercel.json` rewrites every path to that entry. If the app ever fails to load, the entry responds with `{"stage":"bootstrap", "message": …}` instead of `FUNCTION_INVOCATION_FAILED`, so a curl to `/` identifies the fault.
- Required server-side variables: `MONGODB_URI` (or supported `MONGO_URI`) and a unique, strong `JWT_SECRET`. Set `MONGO_DB_NAME` when not using the default. Add `GEMINI_API_KEY`, `FIREBASE_API_KEY`, and `FIREBASE_WEB_CLIENT_ID` for features that use them. Keep these out of the frontend project.
- Ensure MongoDB Atlas network access allows the Vercel backend. Select a function region close to the database where possible.
- To keep the current 10 MiB resume upload limit, enable Fluid Compute, select Performance (4 GB) memory on Pro/Enterprise, and set `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` for Preview and Production. Without the documented 20 MiB request-body beta opt-in, Vercel's 4.5 MB default rejects larger uploads before the backend can handle them.
- Backend rate limiters use process-local memory. Configure Vercel Firewall rate limiting or a shared store if limits must apply globally across concurrent function instances.

### 6. Post-deployment smoke check

After both projects finish deploying, test the actual production URLs:

- Backend `GET /health` returns HTTP 200 JSON with `status: "ok"` and `db: "up"` after startup; HTTP 200 alone is insufficient because the liveness endpoint also reports starting/degraded states with 200.
- Backend `GET /api/jobs` returns HTTP 200 JSON with the expected schema and data (no `X-API-Key` header).
- Frontend `GET /api/jobs` returns the same API data through the production rewrite.
- Open the deployed jobs page and confirm it renders the returned count and has no failed `/api/*` request or browser CORS error.
- Check one protected route with an unauthenticated request and one with a valid test account/token; verify auth, role, and ownership rules.
- Review deployment/build logs for the deployed commit SHA, Node version, missing environment variables, and runtime errors. If a check fails, roll back to the previous known-good deployment and inspect host logs before retrying.

## Release record

For each release, record the frontend and backend commit SHAs, deployed branches, both Vercel project URLs, runtime versions, required environment settings (never secret values), smoke-check results, and any rollback. Do not mark a release ready until the post-deployment checks above pass.

### 2026-11-28 — serverless crash fix (backend only, pending deploy)

- **Backend commit:** `b1ea8cb` on `refector/vercel-deployment-prep`
  (previous: `6138c33`). *Not yet pushed — no deployment has been made from this commit.*
- **Frontend commit:** unchanged; `NEXT_PUBLIC_API_BASE_URL` still expected to be
  `https://jobmatch-ai-server.vercel.app`.
- **Runtime:** Node.js `26.x`; Build `npm run build`; Output Directory unset.
- **Server-side environment settings required (names only):**
  `MONGODB_URI` (or `MONGO_URI` / `DB_USER`+`DB_PASS`+`DB_HOST`), `JWT_SECRET`,
  `NODE_ENV=production`, `MONGO_DB_NAME` if not the default `skillmatchai`;
  optional `GEMINI_API_KEY`, `FIREBASE_API_KEY`, `FIREBASE_WEB_CLIENT_ID`.
- **What changed:** `api/index.js` is now a self-reporting bootstrap around
  `server/app.js`; the PDF/OCR toolchain loads lazily; `middleware/asyncErrorBridge.js`
  routes rejected async handlers to the error middleware; CORS is applied app-wide;
  process-level rejection/exception logging added.
- **Pre-deploy verification:** `npm run build` exit 0; `npm test` 38/38; Vercel
  simulation against the `@vercel/nft` bundle (886 files / 45.3 MB) served `/`,
  `/health`, `/api/jobs` and a 204 CORS preflight, reported a simulated
  module-load failure as JSON, and caught an async handler rejection in 15 ms.
- **Post-deploy smoke results:** _not yet run_ — see `VERCEL_DEPLOYMENT_REPORT.md`
  tasks B1–B2, B12–B15, B18–B19 and B21–B28.
- **Rollback:** none performed.
