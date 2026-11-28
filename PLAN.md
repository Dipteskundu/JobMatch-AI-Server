# SkillMatch AI — Modernization & Market-Ready Implementation Plan

**Compiled:** October 2026 · Based on full codebase audit (frontend + backend), live-site review,
competitive landscape research (25+ competitors), customer-requirements research, and 2026
technology-stack research.

---

## 1. Where the project stands (audit findings)

### 1.1 Critical — trust-killing issues
1. **The core promise doesn't exist.** The recruiter dashboard advertises an "AI Hiring Score
   Formula: Skill Match 50% / Test 30% / Experience 20%" — no such computation exists anywhere
   in the backend. `aiScore` is initialized to `null` and never written. Ranking is actually done
   only by Gemini-graded communication score.
2. **Fabricated marketing content**: fake testimonials attributed to Stripe/Linear/Notion
   executives, "Trusted by 200+/5,000+ teams", "150+ countries", fake founder "Alex Rivera",
   broken stat counter showing "0k+"/"5000k+" — all in `SkillMatch-AI/src/app/page.js` and
   other pages. Legal risk (faked endorsements) and instant credibility killer.
3. **Demo admin credentials hardcoded** on the sign-in page (`admin@manager.com` etc.).
4. **Live `/jobs` shows "Showing 0 jobs"** to logged-out visitors; filters/search are locked
   behind sign-in → zero reason to register.
5. **Fake apply flow**: notification-driven "Apply" uses `setTimeout` with no API call
   (`src/app/components/form/ApplyModal.jsx`).

### 1.2 Security (backend)
- Only ~16 of ~60 endpoints require auth; **admin routes have zero auth** (anyone can approve
  jobs or enumerate user emails).
- Role escalation via `PUT /api/auth/profile/:uid` (role not filtered) and
  `POST /api/auth/sync-user` (accepts role from body).
- Skill-test **correct answers returned to the browser**.
- No rate limiting on paid Gemini endpoints; unescaped `$regex` in admin user search.
- Live credentials (Mongo Atlas password, Gemini key, Firebase service-account JSON) sit
  plaintext in the repo folder — **rotate all three**.
- Offline JWT signature bypass in dev; CORS allows all origins when `CORS_ORIGIN` unset.

### 1.3 Architecture debt
**Frontend (SkillMatch-AI):** Next 16.1 + Tailwind 4 (good) but no centralized state
management; 48 hand-rolled `useEffect` fetches; notification polling copy-pasted in 3 files;
no `middleware.js` (all protection client-side); no tests despite test deps installed; no SEO
(sitemap/robots/OG/per-job metadata); 500-errors silently swallowed by an axios interceptor;
~10 raw `fetch` calls bypassing auth headers; heavy dead code (10+ components, unused deps
including `express`/`cors`/`mongodb` shipped in the frontend).

**Backend (SkillMatch-AI-Server):** plain JavaScript, Express 4, raw MongoDB driver (no
Mongoose, zero indexes), no validation library, deprecated `@google/generative-ai` SDK +
retired `gemini-1.5-flash` in chatbot, 4 copy-pasted Gemini service files, duplicate/conflicting
routes, no tests/CI/logging.

**Matching:** 3 inconsistent scoring implementations (Fit Map 80/20, skill-gap %, notification
fit) — all exact lowercase string comparison. No semantic matching, no embeddings, no AI in
matching at all.

---

## 2. Market intelligence (what customers want)

| Evidence | Source (2025–26) | Implication |
|---|---|---|
| 588 applications/role avg; +26% YoY | Greenhouse | Recruiters need ranking + evidence |
| 48% of seekers ghosted; 94% want feedback, 5.5% get it | Criteria 2026 | **Feedback = wedge** |
| Only 8% of candidates call AI hiring "fair" vs 70% of managers who trust it | Greenhouse Nov 2025 | Explainability is #1 unmet need |
| Assessment completion 60%, drop-off in first 2 minutes | Modern Hire / TestGorilla | ≤10-min micro-assessments, progress UI |
| 86% of recruiters say ≥half of applications AI-written | Greenhouse Oct 2026 | Verified skill proof > keywords |
| EU AI Act: hiring = high-risk, full obligations Dec 2027; NYC LL144 | DLA Piper | Compliance is a product feature for SMBs |
| Skills-based hiring market $4.05B (2026) → $9.04B (2031) | The Business Research Company | Timing is right |

**Competitor gaps owned:** nobody sells assessment + matching + skill-gap as one priced
product; incumbents are quote-only ($35K–$250K/yr) or cheap-but-shallow; no platform shows
*candidates* why they matched/failed and how to fix it; verified-skill integrity is the new
battleground; Hired.com died and Qualified pivoted — pure matching without skill proof fails.

---

## 3. Confirmed technology decisions

| Layer | Decision |
|---|---|
| State management | **Redux Toolkit 2.x + React-Redux 9** — slices: `authSlice`, `uiSlice`, `jobFiltersSlice`, `notificationsSlice`, `applicationSlice`, `learningSlice` + **RTK Query** for all server data (replaces 48 raw fetches + 3× polling). `redux-persist` whitelists `ui` + `jobFilters` only. |
| Database | **Mongoose 9** full typed schemas + `strict` validation + indexes (replaces raw driver; `models/` become enforcing schemas — see §5) |
| Validation | **Zod 4** on every API route input |
| AI layer | Vercel AI SDK 7 patterns + `@google/genai`, model **Gemini 3.8 Flash** (pinned dated IDs), `generateObject` + schema-forced output; one consolidated Gemini service (replaces 4 copies) |
| Matching | Unified explainable Hiring Fit Score → skill taxonomy (ESCO/O\*NET) + adjacency → MongoDB Atlas Vector Search hybrid (vector + BM25) |
| Async jobs | In-process job queue persisted to MongoDB (`jobs_queue`; concurrency-limited worker, restart recovery) — **no Redis/BullMQ by decision** |
| Files | Cloudflare R2 presigned uploads |
| Frontend data | RTK Query; `middleware.js` for route/role protection |
| Payments | Stripe subscriptions + metered AI credits |
| Tests/CI | Vitest + GitHub Actions |

**Avoid:** GraphQL, dedicated vector DBs, fine-tuning as step 1, self-hosted models, Soketi
(unpublished), AI-code detectors, autonomous AI rejection decisions (EU AI Act human-oversight).

---

## 4. New features

### Tier 1 — Differentiators
1. **Explainable Fit Score v2** — one unified engine; components (skill/assessment/experience/
   education/additional) each 0–100, documented weights, **evidence quotes from the resume**,
   shown to both candidate and recruiter.
2. **Two-way transparency** — candidate sees matched/missing skills + learning plan; recruiter
   sees score breakdown; automatic feedback to candidates on rejection.
3. **Micro-assessments ≤10 min** — progress bars, mobile-first, server-graded (answers never
   sent to client), randomized question/option order.
4. **Verified skill proofs** — provenance per skill (`source: resume | assessment | learning |
   self`, `verified: bool`).
5. **Anti-fraud / ghost-job signals** — AI-content resume flags, job-posting freshness.
6. **Candidate career agent** — grounded RAG chat over jobs + own profile with citations.
7. **Recruiter copilot** — pipeline summaries, outreach drafts, JD-grounded interview
   questions; recommendation-only, human decides.
8. **Compliance Center** — AI disclosure notice, audit logs (6-month retention), score
   explanation exports, bias metrics (four-fifths), LL144/EU-AI-Act-ready reports.

### Tier 2 — Table stakes
9. Search/filters open to logged-out users; server-side pagination; `?search=` support.
10. Real applications everywhere (delete fake ApplyModal); application status timeline.
11. Pricing page, `/contact`, working footer links, honest legal pages.
12. SEO: per-job `generateMetadata`, sitemap, robots, OG images, JSON-LD JobPosting.
13. Unified notifications (one mechanism) + email digests.
14. Public REST API + webhooks + **MCP server** (agent-native distribution).

### Tier 3 — SkillForge Learning Hub (NEW — the ecosystem loop)
> Find gaps → learn → prove → get hired.

```
Assessment/apply → skill gap detected → "Close this gap in 2 weeks" CTA
→ learning path (≤10-min lessons + quiz) → verified badge (source: "learning")
→ Hiring Fit Score increases → better matches → apply → new jobs unlocked
```

- **Content pipeline (confirmed):** AI-generated (Gemini) from outlines you approve, with a
  human review queue; versioned.
- **MVP scope (confirmed):** core loop only — tech catalog + 3–5 flagship paths (React,
  Python, SQL, System Design, Communication) + lesson player + quiz→badge + gap→path CTA +
  "jobs you can now apply to" cards.
- **Schemas:** `Technology`, `LearningPath`, `Lesson`, `Quiz`, `UserProgress`, `Certificate`.
- **Routes:** `/learn`, `/learn/[skillId]`, `/learn/[skillId]/[moduleId]`,
  `/learn/[skillId]/quiz`, `/dashboard/learning`.
- **Score integration:** learning-verified skills count in `aiScore.breakdown`.
- **Monetization:** Free = 3 lessons/day + 1 path; Pro = unlimited + certificates + AI mentor.

### Monetization (pricing)
| Tier | Audience | Price | Contents |
|---|---|---|---|
| Free | Candidates | $0 | Profile, resume extraction, matches, 1 path, skill gaps |
| Pro | Candidates | $15–29/mo | Unlimited paths, AI mentor, certificates, priority matches |
| Starter | Recruiters | $99/mo | 2 seats, 3 jobs, basic matching |
| Growth | Recruiters | $399–499/mo | 5 seats, unlimited jobs, fit score + copilot, API |
| Scale | Mid-market | $1,200–2,000/mo | Compliance Center, SSO, ATS integrations, MCP, bias dashboards |
| Add-ons | All | Credit packs | Metered AI actions |

---

## 5. Mongoose data model (Phase 1 deliverable)

```
User            firebaseUid:string@uniq · email:string@uniq · role:enum[candidate,recruiter,admin]
                · status:enum[active,suspended] · profileCompletion:number · timestamps
Candidate       userId:ref User@idx · skills:[{name, level, source:enum[resume,assessment,
                  learning,self], verified:boolean}] · experience:[{title,company,years}]
                · education:[{degree,institution,year}] · certifications · resumeId:ref
                · verifiedSkills · scores:{communication, overall}
Company         ownerId:ref User@idx · name · industry · size · website · verified:boolean
Job             companyId:ref@idx · title · description · requiredSkills:[{name,weight,level}]
                · preferredSkills · experienceMin/Max · education · salary:{min,max,currency}
                · employmentType · location · status:enum[pending,approved,rejected,
                  delete_requested]@idx
Application     jobId:ref@idx · candidateId:ref@idx · status:enum[applied,screening,shortlisted,
                  task_submitted,interview_selected,interview_completed,rejected,hired]@idx
                · aiScore:{total, breakdown:{skillMatch,assessment,experience,education,
                  additional}, evidence:[{factor,quote,source}], modelVersion, computedAt}
                · timeline:[{status,at,by,note}] · feedback
Skill           name@uniq · slug@uniq · aliases:[string] · taxonomy:{escoId,onetId} · category
                · adjacency:[ref Skill] · demand:number
Assessment      jobId?:ref · skills:[ref] · questions:[{type,prompt,options,answerHash}]
                · timeLimitMinutes · passingScore · status:enum[draft,active,archived]
AssessmentResult candidateId@idx · assessmentId@idx · score · perSkill:{skill,correct,total}
                · integrity:{tabExits,pasteEvents,durationSec} · attempt:number
LearningPath    skillId:ref@uniq · title · level:enum[beginner,intermediate,advanced]
                · modules:[{title, lessons:[{id,title,content,durationMin,type}]}]
                · quiz · estimatedHours · status
UserProgress    userId@idx · pathId@idx · completedLessons · quizScores · percent · xp
                · streakDays · completedAt · certificateId
Certificate     userId@idx · skillId · issuedAt · verifiableCode@uniq
Resume          candidateId@idx · fileKey · extractedText · normalizedSkills · experienceYears
Notification    userId@idx · type · entityRef · read:bool@idx{userId,read}
Interview / Task / TaskSubmission / ChatHistory / AuditLog / Subscription / CreditLedger
```
Global `strict` validation + indexes on every query path (`firebaseUid`, `jobId+candidateId`
unique, `status`, `userId+read`).

---

## 6. Phased roadmap

### Phase 0 — Emergency (Week 1) ✅ MOSTLY COMPLETE (Oct 2026)
- [ ] **Rotate credentials** — ⚠️ USER ACTION REQUIRED: Mongo Atlas password, Gemini key
      (current key is rejected as "reported as leaked"), Firebase service-account key.
      (Can't be done from code — must be done in the cloud consoles.)
- [x] **Delete fabricated content** — landing page PARTNERS logo wall, fake testimonials
      (Stripe/Linear/Notion execs), fake STATS + broken counter, fake founder "Alex Rivera",
      "Trusted by 5,000+/200+/500+ teams", "150+ countries", "98% accuracy", demo admin
      credentials on sign-in, fake "Sarah Jenkins @ Meta" testimonial, unconditional "PRO"
      badge, fake "180 days" expiry claims. Branding normalized to "SkillMatch AI".
- [x] **Replace fake ApplyModal** — rewritten to call the real
      pre-apply-check → apply endpoints (the notification deep-link flow silently did nothing
      before); fake landing-page apply entry removed.
- [x] **Auth + validation on critical endpoints** — (done in Phase 1) profile-update whitelist
      blocks role escalation; sync-user role settable only on insert; admin search regex
      escaped + bounded; rate limiting on AI endpoints. NOTE: admin routes still lack an
      auth/role gate — Phase 2.
- [x] Missing `/contact` page created; footer `#` links fixed; dead admin sidebar links removed.

### Phase 1 — Foundations (Weeks 2–5) ✅ COMPLETE (Oct 2026)
- [x] **Redux Toolkit + RTK Query** migration — `src/app/store/` (store, slices: auth/ui/
      jobFilters/notifications, apiSlice over apiClient with token interceptor; 3× duplicated
      notification polling replaced by one `useNotificationsPolling`; AuthContext/ThemeContext
      kept as shims). Includes fix for RTK-Query-v2 `meta.arg` bug (ownerUid/markRead) with
      regression tests.
- [x] **Mongoose 9 schema layer** — 18 models (`models/index.js`) mapped to exact existing
      collection names, indexes synced via `config/mongoose.js` (17/18 synced; users.email
      blocked by 2 duplicate emails in live data), 93-skill starter seed (`models/skillSeed.js`).
- [x] **Zod validation** on highest-risk routes (`middleware/validate.js`, `lib/schemas.js`):
      admin users search (regex-escaped + bounded), profile update (field whitelist — role
      escalation blocked), sync-user (role only on insert), jobs, apply, skill-test, fit,
      application status.
- [x] Consolidated 4 Gemini services → **`services/llm.js`** (`@google/genai`, pinned
      env-overridable fallback chain, retired model IDs removed, structured call logs).
      Plus: helmet, express-rate-limit (strict AI limiter), CORS warning.
- [x] `middleware.js` route/role protection (UX gating via sm_role/sm_session cookies;
      real enforcement = backend auth, later phase) + `?redirect=` support on sign-in.
- [x] Dead code cleanup — removed unused deps (express/cors/mongodb in frontend), 10 dead
      files, dead footer/about/sidebar links, created real `/contact` page.
- [x] GitHub Actions CI (`.github/workflows/ci.yml`, path-filtered frontend/backend jobs)
      + Vitest suites: **89/89 tests passing** (41 frontend + 48 backend), lint clean,
      build passing. Root `package.json` with convenience scripts.

### Phase 2 — Product Engine (Weeks 6–9) ✅ CORE COMPLETE (Oct 2026)
- [x] **One unified Hiring Fit Score service** — `services/fitScore.js` (pure engine) +
      `services/fitScoreService.js` (DB glue) + `services/skillNormalize.js` (canonical skill
      vocabulary, 93-skill seed, alias/adjacency-aware). Weights 45/25/15/10/5 with documented
      redistribution when factors are N/A; adjacent-skill credit 0.6; missing skills never
      auto-award; neutral 50 for skill-less jobs. All 3 legacy scoring implementations replaced;
      `aiScore` now written on apply + recomputed on assessment/profile changes;
      `POST /api/applications/:id/recalculate` added; recruiter `topCandidates` ranked by
      `aiScore.total`. Fake frontend formula replaced with real weights + evidence.
- [x] **Skill taxonomy** — `skills` collection (93 seeded) with aliases + adjacency; normalization
      used in all scoring paths.
- [x] **Semantic matching infrastructure** — `services/embeddings.js` (Gemini embeddings,
      self-disabling while key invalid — activates on key rotation), Atlas Vector Search index
      **created** on live cluster (`scripts/create-vector-index.js`). Hybrid scoring ready;
      per-skill embeddings + `$vectorSearch` retrieval = Phase 3.
- [x] **Candidate-facing Fit Map** — full explainability modal (score ring, weighted breakdown
      bars, evidence list, matched/adjacent/missing groups, gap→learning CTA, legacy-shape
      fallback); score badges on applications/applicants; rejection feedback surfaced with
      skill-gap CTA.
- [x] **Micro-assessment redesign** — answers never returned to client (salted SHA-256
      `answerHash`, regression-tested), server-side option shuffling, server-enforced 10-min
      limit with 30s grace, atomic anti-replay, `assessment_results` persistence, offline
      question fallback bank (works while Gemini key invalid). UI: framing step, progress bar,
      countdown, question-dot navigation, review+confirm, auto-submit at 0, honest error/cooldown
      states, mobile-first.
- [ ] Admin-route auth gates + remaining route validation → deferred to Phase 5 hardening.

### Phase 3 — AI Features (Weeks 10–13)
- [x] In-process job queue (MongoDB-persisted `jobs_queue`, no Redis — user decision):
      resume parse→extract→normalize→embed pipeline; prompt-injection defenses
      (`services/injectionGuard.js`); golden-set evals in CI (`npm run eval`, 72 checks).
      Langfuse tracing not selected — deferred indefinitely.
- [x] LLM provider fallback — Gemini primary → OpenRouter free models (auto-fallback,
      cooldown + re-probe; `LLM_PROVIDER`/`OPENROUTER_MODELS` env config).
- [x] Grounded candidate career agent (job retrieval + cited sources + hardened prompts).
- [x] Recruiter copilot (pipeline summaries, outreach drafts, interview questions;
      recommendation-only drafts, ownership-checked).
- [x] AI job-post generation + skill chips (editable AI draft on post-job form).

### Phase 4 — SkillForge Learning Hub MVP (Weeks 14–17)
- [x] Content pipeline: admin-approved outlines → LLM drafts (`/api/admin/learning/*`,
      review-queue edits, versioned publish; AI_UNAVAILABLE 503 when LLM down).
- [x] Tech catalog + 5 flagship paths (React, Python, SQL, System Design, Communication;
      44 hand-authored lessons, 25 quiz questions seeded via `npm run seed:learning`)
      + lesson player + quiz → verified badge/certificate.
- [x] Gap→path CTA (FitMapModal → `/api/learning/match-paths` → `/learn/[pathId]`)
      + "jobs you can now apply to" cards after quiz pass.
- [x] Schemas (Technology, LearningPath, UserProgress, Certificate), routes (`/learn`,
      `/learn/[pathId]`, `/learn/[pathId]/lessons/[lessonId]`, `/learn/[pathId]/quiz`,
      `/dashboard/learning`), score integration (quiz pass → skill `source:"learning",
      verified:true` → next fit recompute counts it), free/Pro entitlements
      (3 lessons/day + 1 path free; `users.plan`, Stripe enforcement in Phase 5).

### Phase 5 — Trust & Launch (Weeks 18–22)
- [x] SEO package (metadata, sitemap, robots, JSON-LD, open filters for guests).
- [x] Compliance Center v1 (AI disclosure, audit logs, score exports, bias metrics).
- [x] Stripe subscriptions + metered credits. *(code complete + env-gated; `configured:false` until Stripe keys are added)*
- [x] Public REST API + MCP server.
- [x] Pricing page with real plan data. *(case-study pages dropped by decision — the old page was fabricated content)*
- [x] Performance, security headers, load testing, Sentry, SOC 2 kickoff. *(helmet headers live; `scripts/loadtest.js` ready; Sentry env-gated both sides; `docs/SOC2-CHECKLIST.md`)*

---

## 7. Success metrics

| Metric | Today | Target @ launch |
|---|---|---|
| Auth-protected endpoints | ~16/60 | 60/60 |
| Assessment completion | ~60% est. | ≥85% |
| Score explainability | fake formula | evidence-backed, shown to both sides |
| SEO | 0 indexed job pages | sitemap + JobPosting rich results |
| Tests / CI | 0 | suite runs in CI on every PR |
| Revenue | $0 | Stripe live, 3 tiers |
