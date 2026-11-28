# JobMatch AI — Vercel Deployment Failure: Full Report & Fix Plan

> **Status:** 🔴 Backend NOT responding in production
> **Date of investigation:** 28 Nov 2026
> **Backend URL:** https://jobmatch-ai-server.vercel.app
> **Frontend URL:** https://jobmatch-ai-rust.vercel.app
> **Backend branch:** `refector/vercel-deployment-prep` (HEAD `6138c33` — "solve the server crash issue")
> **Purpose of this file:** Full evidence report first, then an actionable, checklist-style fix plan so progress can be tracked task-by-task.

---

# PART A — FULL INVESTIGATION REPORT

## A.1 Executive summary

The backend Vercel function **crashes during module load, before Express ever handles a request**. Every single path (`/`, `/health`, `/api/*`, OPTIONS preflight, even static-looking paths) returns HTTP 500 with `FUNCTION_INVOCATION_FAILED`.

**CORS is NOT the cause.** The function never produces a response, so no CORS header can ever be sent. The CORS configuration itself is also correct (details in A.5).

The frontend is healthy: the site renders, and its `/api/*` rewrite correctly proxies to a backend Vercel function (verified by the two-hop `x-vercel-id` chain). The failure is entirely on the backend side.

## A.2 Live production evidence (probed on 28 Nov 2026)

| # | Request | Result |
|---|---|---|
| 1 | `GET https://jobmatch-ai-server.vercel.app/` | ❌ **500** `FUNCTION_INVOCATION_FAILED` |
| 2 | `GET .../health` | ❌ **500** `FUNCTION_INVOCATION_FAILED` |
| 3 | `GET .../api/jobs` | ❌ **500** `FUNCTION_INVOCATION_FAILED` |
| 4 | `OPTIONS .../api/jobs` (CORS preflight) | ❌ **500** `FUNCTION_INVOCATION_FAILED` |
| 5 | `GET .../README.md`, `.../vercel.json`, `.../favicon.ico` | ❌ **500** (rewrite → function) |
| 6 | Custom `x-matched-path` header variants (4 tries) | ❌ **500** (no change) |
| 7 | `POST` with 6 MB body | ⚠️ **413** `FUNCTION_PAYLOAD_TOO_LARGE` |
| 8 | `GET https://jobmatch-ai-rust.vercel.app/` (frontend) | ✅ **200** HTML |
| 9 | `GET https://jobmatch-ai-rust.vercel.app/api/jobs` (Next proxy) | ❌ **500** `FUNCTION_INVOCATION_FAILED`, `x-vercel-id: bom1:bom1::…` (2 hops) |
| 10 | Latency, 6 consecutive requests | 916 / 932 / 962 / 982 / 1008 / 1447 ms (cold-start-ish every time) |

**Headers seen:** `x-vercel-error: FUNCTION_INVOCATION_FAILED`, `x-vercel-cache: MISS`, `server: Vercel`, `content-type: text/plain`.

**What probe #7 proves:** Vercel's edge/proxy layer works and requests DO reach the function pipeline (it rejected the oversized body at the edge). So routing, DNS, domains and the rewrite are fine.

**What probe #9 proves:** The frontend's `NEXT_PUBLIC_API_BASE_URL` **is** set to a valid HTTPS backend origin (the production build would have failed otherwise), and the Next.js rewrite **does** proxy to a backend Vercel function which then crashes.

**Official meaning** (https://vercel.com/docs/errors/FUNCTION_INVOCATION_FAILED):
> "The runtime process (Node.js, Bun, Python, etc.) has crashed." / "Node.js or Bun threw an unhandled rejection / uncaught exception."

## A.3 The core deduction

If Express had handled these requests, we would see **JSON** (`404 Route not found`, or a 500 about a missing `MONGODB_URI`). We never see JSON — only Vercel's plain-text error page.

Critically, `GET /` is a trivial handler (`api/index.js:81`) registered **before** any database middleware, and `/health` never blocks on the DB either. Both would answer instantly. They don't ⇒ **the process dies while loading the function module**, i.e. inside Vercel's `await import(entrypoint)` step, before any route runs.

## A.4 Root-cause analysis — what was ruled out (with evidence)

| # | Hypothesis | Verdict | Evidence |
|---|---|---|---|
| 1 | Missing `MONGODB_URI` / `JWT_SECRET` / env vars | ❌ Ruled out | Express would return JSON 500; `/` and `/health` don't touch the DB at all |
| 2 | Node.js `26.x` unsupported on Vercel | ❌ Ruled out | Vercel docs (last updated Feb 2026): **26.x is the current default** |
| 3 | `maxDuration: 120` exceeds plan limit | ❌ Ruled out | Hobby max = 300s, Pro = 800s |
| 4 | `package-lock.json` out of sync → `npm ci` fails the build | ❌ Ruled out | `npm ci --dry-run` → "up to date"; 13/13 deps match lock root, no version mismatches |
| 5 | Build command broken | ❌ Ruled out | `npm run build` (`node --check api/index.js` + dynamic import) exits 0 locally |
| 6 | Source files not committed to git | ❌ Ruled out | Every non-`node_modules` file in the traced bundle is tracked by git; only `.env` is ignored (expected) |
| 7 | **Function bundle missing files on Vercel** | ❌ Ruled out (locally) | Rebuilt Vercel's exact bundle with `@vercel/nft`: **884 files / 45.3 MB**, imported it in an isolated directory → **"LOADED OK"**, survived 5s with no unhandled rejection, exit code 0, peak RSS 121 MB, and even ran under a 256 MB heap cap |
| 8 | Wrong export shape for Vercel's handler detection | ❌ Ruled out | Verified against Vercel's real runtime source (`serverless-handler.mts` + `bundling-handler.js`): a default-exported Express app is detected as a Node `(req,res)` handler (uppercase `GET/POST/...` and `.fetch` are absent; `.listen` present ⇒ Vercel skips its own helpers) |
| 9 | Rewrite destination `/api/index` wrong | ❌ Ruled out | A function IS invoked (the 413 proves the edge → function path) |
| 10 | CORS misconfiguration | ❌ Ruled out | See A.5 — the failure happens before Express/CORS, and the config is correct anyway |
| 11 | Frontend `NEXT_PUBLIC_API_BASE_URL` missing/wrong | ❌ Ruled out | Frontend production build hard-fails if it's missing or points at localhost; probe #9 shows the proxy reaches a backend function |
| 12 | Native modules (bcrypt prebuild, `@napi-rs/canvas`) | ⚠️ **Suspect (B)** | All platform variants ARE in `package-lock.json`, but only the **win32** binary is installed/traced locally — see A.6 |

## A.5 CORS analysis (requested explicitly)

**Configuration** (`api/index.js:68-76`):

```js
app.use("/api", cors({
  origin: "*",
  methods: ["GET","HEAD","POST","PUT","PATCH","DELETE","OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: false,
}));
```

**Findings:**

- ✅ Mounted at `/api` — I verified **every** API route lives under `/api/*` (the auth router is mounted with the `/api/auth` prefix; all other routers define full `/api/...` paths). So the middleware covers the whole API surface.
- ✅ It is registered **before** the JWT gate and before the routes ⇒ OPTIONS preflight is answered by `cors()` and never hits `verifyToken`.
- ✅ `origin: "*"` + `credentials: false` is internally consistent (you authenticate with `Authorization: Bearer <JWT>`, not cookies). If you ever set `credentials: true`, `*` becomes invalid and you must echo the request origin instead.
- ✅ `allowedHeaders` covers exactly what `apiClient.js` sends (`Content-Type`, `Authorization`).
- ✅ The frontend makes **zero direct cross-origin calls** — every browser request is same-origin `/api/*` and goes through the Next.js rewrite proxy (`next.config.mjs`). Grep of `JobMatch-AI/src` found no `${API_BASE}` request construction, no direct `fetch`/axios/EventSource to the backend origin. **So CORS is not even on the critical path.**
- ⚠️ Minor: `/` and `/health` are outside the `/api` mount, so they send no CORS headers. Harmless today (server-side proxy + curl only), but worth fixing for completeness.
- ⚠️ No `Vary: Origin` (not needed while `origin` is a static `*`).

**Conclusion: CORS is correctly configured and is NOT the reason for the outage.** When the function is fixed, CORS will start working automatically because headers are only emitted when Express actually responds.

## A.6 The two remaining candidate causes

### Candidate A — The live deployment is stale (builds are failing)

Vercel only switches the production alias **after a successful build**. The last three commits changed `vercel.json`:

| Commit | Date | Change |
|---|---|---|
| `68c2ece` | 16 Nov | Replaced legacy `version:2` + `builds` + `routes` with `"rewrites": [{ source: "/(.*)", destination: "/api/index" }]` |
| `aff8bcb` | 28 Nov | Added `functions["api/index.js"].includeFiles` (brace-glob for tesseract/traineddata) + `maxDuration: 120` |
| `6138c33` | 28 Nov 01:21 | Added `$schema`, `"framework": null`, `"buildCommand": "npm run build"` ("solve the server crash issue") |

If any of these failed to build on Vercel, **the domain is still serving an older, broken deployment** — which would explain why nothing the user commits ever fixes the 500.

### Candidate B — Linux-runtime-only crash while loading the bundle ⭐ prime suspect

Static import chain at module load:

```
api/index.js
 ├─ routes/resume.routes.js
 │   └─ controllers/resumeController.js
 │       └─ services/resumeParserService.js        ← runs at MODULE LOAD
 │            require("pdf-parse/worker")  →  require("@napi-rs/canvas")   ← NATIVE .node binary, NO try/catch
 │            require("pdf-parse")
 │            require("tesseract.js")
 │            require("@tesseract.js-data/eng")
 │            require.resolve("tesseract.js/src/worker-script/node/index.js")
 │            PDFParse.setWorker(pdfWorker.getData())   ← executes immediately
 └─ routes/auth.routes.js  →  import bcrypt from "bcrypt"   ← NATIVE .node binary
```

Evidence:

- `node_modules/pdf-parse/dist/worker/cjs/index.cjs:45` does a **bare** `require("@napi-rs/canvas")` and then sets `global.DOMMatrix/Path2D/ImageData` — no guard.
- `@napi-rs/canvas` is **optional** and platform-specific. Locally only `node_modules/@napi-rs/canvas-win32-x64-msvc` is installed (Windows). The lockfile *does* contain `@napi-rs/canvas-linux-x64-gnu` / `-musl`, so a correct Linux `npm ci` should provide it — **but if it is omitted, fails to install, or isn't file-traced into the function bundle, `require` throws and the whole API dies on every route, including `/`.** This matches the observed failure signature exactly.
- Same class of risk: `bcrypt`'s `prebuilds/linux-x64/bcrypt.node` (bcrypt ships all prebuilds inside the package → generally safe).
- My local reconstruction only proves the **Windows** variant of this chain is healthy; it cannot prove the Linux one.

**Both candidates are consistent with all evidence. They must be separated by the tests in Part B (steps B1–B3).**

## A.7 Things verified as healthy / deployment-ready

- ✅ Node `26.x` in `package.json#engines` and `.nvmrc` → supported by Vercel.
- ✅ `vercel.json` rewrite → correct target (`/api/index` resolves to `api/index.js`).
- ✅ `maxDuration: 120` within plan limits.
- ✅ Lockfile in sync; `npm ci --dry-run` passes.
- ✅ Build command passes.
- ✅ All required source/config files tracked in git (only `.env` ignored, by design).
- ✅ `config/dotenv.js` correctly avoids overriding Vercel-provided env vars (`override: !isVercel`).
- ✅ DB layer is serverless-aware: `globalThis.__mongoCache`, 5s bounded connect attempts, 3 retries, state-based `/health`.
- ✅ `index.js` correctly skips `app.listen()` when `process.env.VERCEL` is set.
- ✅ Frontend: `NEXT_PUBLIC_API_BASE_URL` mandatory + validated (HTTPS, no path, non-loopback) at production build time.
- ✅ Frontend: all browser API calls are same-origin through the `/api/:path*` rewrite proxy.
- ✅ Vercel edge/proxy pipeline functional (proven by the 413 probe).

---

# PART B — STEPS TO SOLVE THE PROBLEM

Legend: `[ ]` = not started, `[~]` = in progress, `[x]` = done.

## Phase 1 — Diagnose (must be done first: these decide between candidate A and B)

- [ ] **B1. Check deployment build status**
      Vercel → backend project → **Deployments** → is the latest commit (`6138c33`) **"Ready" (green)** or **"Error" (red)**?
      If red → read the build log; that alone may be the whole story (then go straight to Phase 3).
      CLI alternative: `vercel inspect https://jobmatch-ai-server.vercel.app --json`
- [ ] **B2. Read the runtime error**
      Vercel → backend project → **Logs** → Runtime/Function errors (or `vercel logs https://jobmatch-ai-server.vercel.app`).
      Capture the exact stack trace / `Cannot find module …` / `GLIBC…` message.
- [x] **B3. Binary test — separate "config problem" from "code problem"** ✅ *superseded by B5*
      ~~Temporarily replace `api/index.js` with a zero-dependency handler~~ —
      **superseded by B5**: `api/index.js` is now the permanent zero-dependency
      bootstrap, so `GET /` already distinguishes the two cases for you:
      `{"stage":"bootstrap"}` JSON ⇒ the app bundle failed to load (Phase 2 fixed
      it); a bare `FUNCTION_INVOCATION_FAILED` ⇒ the function is never invoked
      (project/branch/build config → Phase 3). Still run it only if B1 shows a
      red build that no log explains.
- [ ] **B4. Post results here** (paste build status + stack trace) so remaining Phase 1/3 items can be closed out.

## Phase 2 — Fix the code (candidate B) — ✅ ALL DONE

- [x] **B5. Convert `api/index.js` into a self-reporting bootstrap** ✅
      `api/index.js` is now a dependency-free bootstrap: it lazy-loads the Express
      app with `import("../server/app.js")` inside a try/catch. On failure it
      responds `500 {"stage":"bootstrap","message":"The API failed to load: …"}`
      with `name`, `code` and `process.version` (plus `stack` outside production)
      instead of Vercel's `FUNCTION_INVOCATION_FAILED`. The Express app moved to
      **`server/app.js`** (outside `api/`, so Vercel does not build a second,
      unused function; both folders are at the repo root, so no relative import
      had to change). The bootstrap also exposes `handler.listen`, which is the
      exact test Vercel's `serverless-handler` uses to recognise an Express app —
      that keeps Vercel's own `res.send`/`res.json`/body-parser helpers off `res`,
      so Express keeps full control.
- [x] **B6. Make `services/resumeParserService.js` lazy** ✅
      The module-scope `require("pdf-parse/worker")`, `require("pdf-parse")`,
      `require("tesseract.js")`, `require("@tesseract.js-data/eng")`,
      `require.resolve(...)` and the immediate `PDFParse.setWorker(...)` call
      moved into a cached `loadPdfStack()` that runs on first resume upload. A
      binding failure now degrades to a **503 "PDF processing is unavailable"** on
      that one endpoint instead of failing the import of every route.
- [x] **B7. Guard `bcrypt`/`@napi-rs/canvas` load failures** ✅
      Any native-binding failure while loading the app is now caught by the B5
      bootstrap and returned as readable JSON (never an opaque platform 500), and
      `logPdfFailure()`'s `require.resolve` probes were wrapped so the diagnostic
      itself can no longer throw.
- [x] **B8. Wrap all async route handlers** ✅
      New `middleware/asyncErrorBridge.js` patches Express's `Layer.handle_request`
      / `handle_error` so a promise returned by an `async` handler is routed to
      the error middleware. It calls `next()` at most once per request and logs
      (instead of re-raising) a rejection that arrives after the response was
      flushed. No per-route edits were needed — all 60+ async handlers are
      covered automatically.
- [x] **B9. Add a top-level safety net** ✅
      `process.on("unhandledRejection")` and `process.on("uncaughtException")`
      handlers installed in `api/index.js` before the app loads; both log the full
      stack and keep the instance alive.
- [x] **B10. Reduce cold-start surface** ✅
      `pdf-parse`, `pdfjs`, `tesseract.js`, the OCR language data and
      `PDFParse.setWorker()` are no longer part of module load (`mammoth` was
      already lazy). Cold start now only pulls the API surface itself.
- [x] **B11. Re-run local checks** ✅ — `npm run build` exits 0 and
      `npm test` passes **38/38** (including the OCR/resume tests, which prove the
      lazy toolchain still works end-to-end).

## Phase 3 — Fix the deployment/project config (candidate A)

- [ ] **B12. Confirm the Vercel backend project points at the right repo + branch**
      Repository = `JobMatch-AI-Server`, Production branch = `refector/vercel-deployment-prep` (or `main`, but be deliberate — `main` is currently behind by 3 commits).
- [ ] **B13. Confirm project settings**
      Root Directory = repository root (not a sibling folder); Node.js Version `26.x`; Install Command `npm ci`; Build Command `npm run build`; Output Directory unset.
- [ ] **B14. Set backend env vars** (backend project only, Production + Preview)
      `MONGODB_URI` (or `MONGO_URI`), `JWT_SECRET` (strong/unique), `NODE_ENV=production`, `MONGO_DB_NAME` if not using the default, plus `GEMINI_API_KEY` / `FIREBASE_API_KEY` / `FIREBASE_WEB_CLIENT_ID` for those features.
- [ ] **B15. Verify MongoDB Atlas network access** allows Vercel (0.0.0.0/0 or Vercel IPs) and the selected function region is close to the cluster.
- [x] **B16. Validate `vercel.json` `functions.includeFiles`** ✅
      Verified against Vercel's `@vercel/node` source: `functions["api/index.js"].includeFiles`
      is merged into `config.includeFiles` and handed to `glob(pattern, workPath)`
      (node-glob → brace expansion is supported and a no-match never throws).
      Also confirmed it is genuinely required: `@vercel/nft` traces only **7 of 22**
      `tesseract.js-core` files, while `@tesseract.js-data/eng/4.0.0/eng.traineddata.gz`
      and the worker script *are* traced. `maxDuration: 120` stays (Hobby max is 300s).
- [ ] **B17. Confirm the new deployment is "Ready"** and re-run `GET /` → must return JSON, not `FUNCTION_INVOCATION_FAILED`.

## Phase 4 — Frontend wiring

- [ ] **B18. Frontend project env var**
      `NEXT_PUBLIC_API_BASE_URL=https://jobmatch-ai-server.vercel.app` (exact origin, **no** `/api` suffix, no trailing slash) for Production.
- [ ] **B19. Redeploy the frontend** after changing it (the value is inlined at build time; changing it without redeploying has no effect).
- [x] **B20. Confirm no direct cross-origin browser calls** ✅
      Grep of `JobMatch-AI/src` found no `${API_BASE}` request construction and no
      `fetch`/axios/EventSource to the backend origin: every browser call is
      same-origin `/api/*` through the Next.js rewrite. CORS is now also applied
      app-wide in `server/app.js` (it previously only covered `/api`, leaving `/`
      and `/health` without headers).

## Phase 5 — Post-deploy smoke tests

- [ ] **B21.** `GET https://jobmatch-ai-server.vercel.app/health` → HTTP 200 **and** JSON `"status":"ok"`, `"db":"up"` (HTTP 200 alone is NOT enough — the endpoint reports `starting`/`degraded` with 200 too).
- [ ] **B22.** `GET .../api/jobs` → 200 with the expected JSON schema (no auth header).
- [ ] **B23.** `GET https://jobmatch-ai-rust.vercel.app/api/jobs` → identical data through the production rewrite.
- [ ] **B24.** CORS preflight: `OPTIONS /api/jobs` with `Origin: https://jobmatch-ai-rust.vercel.app` → 204 with `access-control-allow-origin: *` and `access-control-allow-headers: content-type, authorization`.
- [ ] **B25.** Protected route without a token → 401; with a valid token → 200; wrong role → 403.
- [ ] **B26.** Open the deployed jobs page — expected count renders, no failed `/api/*` requests, no console CORS errors.
- [ ] **B27.** Resume upload with a PDF < 4.5 MB works; > 4.5 MB will 413 until the large-body beta is enabled (see Known Limitations).
- [ ] **B28.** Check deployment/build logs for commit SHA, Node version, missing env vars, runtime errors.

## Phase 6 — Known Vercel limitations (accept or configure)

- [ ] **B29.** Request body limit: backend accepts 10 MiB resume files but Vercel's default is **4.5 MB** → enable Fluid Compute, Performance (4 GB) memory (Pro/Enterprise), set `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1`.
- [ ] **B30.** Rate limiters are per-process/per-instance — add Vercel Firewall rate limiting or a shared store if global limits matter.
- [~] **B31. Record a release entry** — *in progress*: a 2026-11-28 entry (backend SHA `b1ea8cb`, branch, Node version, env var **names**, pre-deploy verification results) has been added to `DEPLOYMENT_READINESS.md`. Project URLs and post-deploy smoke results get filled in once B1/B2/B21–B28 run.

---

## Progress tracker

| Phase | Tasks | Done | In progress | Remaining |
|---|---|---|---|---|
| Phase 1 — Diagnose (B1–B4) | 4 | 1 | 0 | 3 |
| Phase 2 — Fix code (B5–B11) | 7 | **7** | 0 | 0 |
| Phase 3 — Fix config (B12–B17) | 6 | 1 | 0 | 5 |
| Phase 4 — Frontend (B18–B20) | 3 | 1 | 0 | 2 |
| Phase 5 — Smoke tests (B21–B28) | 8 | 0 | 0 | 8 |
| Phase 6 — Limitations (B29–B31) | 3 | 0 | 1 | 2 |
| **Total** | **31** | **10** | **1** | **20** |

> **Blocked on your Vercel account:** B1, B2, B4, B12–B15, B17–B19, B21–B29.
> **Done in code, verified locally:** B3, B5–B11, B16, B20. B31 is in progress.

### ✅ Changes made in this session (code is ready to deploy)

| File | Change |
|---|---|
| `api/index.js` | **Rewritten** as a dependency-free bootstrap: lazy-loads the app, self-reports load failures as JSON, installs process safety nets, exposes `.listen` so Vercel skips its helper injection |
| `server/app.js` | **New** — the Express app (moved out of `api/`), CORS now applied app-wide, async-error bridge installed |
| `middleware/asyncErrorBridge.js` | **New** — routes rejected `async` handler promises to the Express error middleware (`next()` at most once per request) |
| `services/resumeParserService.js` | PDF/OCR toolchain (`pdf-parse`, `pdfjs`, `tesseract.js`, traineddata, `PDFParse.setWorker`) now loads lazily and degrades to a 503 |
| `index.js` (root) | Local entry now imports `./server/app.js` |
| `package.json` | `build` now syntax-checks all three entries and smoke-loads the app + bootstrap |
| `tests/apiFailureMode.test.js` | Imports `../server/app.js` |
| `README.md` | Entry-point / deployment docs updated |

### ✅ Local verification performed

| Done | Item |
|---|---|
| ✅ | `npm run build` → exit 0 |
| ✅ | `npm test` → **38/38 pass** (includes lazy OCR/resume tests) |
| ✅ | Rebuilt Vercel's exact bundle with `@vercel/nft`: **886 files / 45.3 MB** — confirmed the dynamic `import("../server/app.js")` **is** traced (no missing files) |
| ✅ | Simulated Vercel's `compileUserCode` + real HTTP round-trip against the isolated bundle: handler detected as a plain `(req, res)` function, `hasListen=true` (helpers skipped) |
| ✅ | `GET /` → 200 JSON, `GET /health` → 200 JSON, `GET /api/jobs` → JSON error, `GET /nope` → JSON, all with `access-control-allow-origin: *` |
| ✅ | **Preflight** `OPTIONS /api/jobs` → **204**, `access-control-allow-origin: *`, `access-control-allow-headers: Content-Type, Authorization` |
| ✅ | **Failure simulation**: replaced `server/app.js` with a module-scope `throw` → got `{"stage":"bootstrap","message":"The API failed to load: Simulated native binding failure: Cannot find module '@napi-rs/canvas-linux-x64-gnu'"}` instead of `FUNCTION_INVOCATION_FAILED` |
| ✅ | **Async bridge test**: an `async` route that throws reached the error middleware in 15 ms (no hang, no crash) |
| ✅ | `includeFiles` glob validated against Vercel's `@vercel/node` source (node-glob, brace expansion OK, no-match never throws) |
| ✅ | Frontend cross-origin usage audit → zero direct backend-origin calls |

### Investigation work already completed (no action needed)

| Done | Item |
|---|---|
| ✅ | Probed all 4 live endpoints + preflight + oversized-body + static paths |
| ✅ | Probed frontend site + frontend `/api/*` proxy chain |
| ✅ | Measured latency (cold-start pattern) |
| ✅ | Verified Vercel docs: Node 26.x supported, maxDuration limits, `FUNCTION_INVOCATION_FAILED` meaning |
| ✅ | Verified Vercel handler-detection source code (Express default export is valid) |
| ✅ | Rebuilt Vercel's function bundle with `@vercel/nft` (884 files / 45.3 MB) and imported it in isolation — healthy on Windows |
| ✅ | Ran the bundle with and without production-like env + 5s soak → no unhandled rejection, exit 0 |
| ✅ | Memory/cold-start check → 121 MB RSS, OK under a 256 MB heap cap |
| ✅ | `npm run build` passes; `npm ci --dry-run` passes; lockfile 13/13 in sync |
| ✅ | Git tracking audit → all bundle files tracked, only `.env` ignored |
| ✅ | CORS config audit + frontend cross-origin usage audit |
| ✅ | Route-prefix audit → all routes under `/api`, auth router prefixed correctly |
| ✅ | Identified the module-scope native-import chain (`pdf-parse` → `@napi-rs/canvas`, `bcrypt`) as prime suspect |

---

*Progress: **10/31 done, 1 in progress** — every code-side fix (Phase 2) is complete and verified locally; the backend is ready to push and deploy.*

*Next action (needs your Vercel account): **B1 + B2** — Deployments → check the latest build is "Ready", then Logs → copy the runtime error (if any). After that **B12–B15** (project settings + env vars) and **B18–B19** (frontend env var + redeploy), then run the Phase 5 smoke tests **B21–B28**.*
