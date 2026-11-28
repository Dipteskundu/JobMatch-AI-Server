# SkillMatch AI — Learning Hub

> **AI-powered personalized technical learning, skill assessment, and progress tracking**

**Project:** SkillMatch AI — Outcome-Driven Intelligent Hiring Platform  
**Feature:** Learning Hub  
**Specification Version:** 1.2  
**Status:** Planned / MVP scope defined

## Overview

The **Learning Hub** is a public-facing, full-page feature of SkillMatch AI where visitors can explore technical learning paths before signing in. Registered users—including candidates and recruiters—can generate personalized learning plans, study AI-generated lessons inside the application, take skill assessments, and save their progress.

Candidates can review their assessment history, results, and skill improvement in a dedicated **Assessment Tracking** section of their private dashboard. Learning Hub practice assessments remain separate from formal recruitment assessments.

## Core Capabilities

- **Public Learning Hub:** Explore learning paths, previews, and assessment categories without logging in.
- **Predefined Learning Paths:** Follow curated technical roadmaps with modules, lessons, practice, and assessments.
- **AI-Personalized Plans:** Create custom roadmaps from learning goals, existing skills, proficiency, and available study time.
- **Optional Diagnostic Test:** AI recommends a baseline assessment when useful; users may skip it.
- **In-App AI Lessons:** Learn through explanations, examples, code snippets, practical applications, and lesson-specific AI assistance.
- **Skill Assessments:** MCQs, code-output questions, and short written answers in the MVP.
- **Persistent Progress:** Resume plans and view lesson completion and assessment history after signing in.
- **Candidate Assessment Tracking:** Review previous attempts, scores, topic-wise performance, and improvement recommendations from the candidate dashboard.

## User Access and Permissions

| Capability | Guest | Registered User | Candidate Dashboard | Admin |
|---|---|---|---|---|
| View Learning Hub landing page | Yes | Yes | — | Yes |
| Browse published paths and previews | Yes | Yes | — | Yes |
| Generate and save AI learning plans | Sign-in required | Yes | — | Yes |
| Enroll in paths and access full lessons | Sign-in required | Yes | — | Yes |
| Use lesson-specific AI assistant | Sign-in required | Yes | — | Yes |
| Take tracked skill assessments | Sign-in required | Yes | — | Yes |
| Save personal learning progress | Sign-in required | Yes | — | Yes |
| Review own assessment results | Sign-in required | Yes | Yes | Own results |
| Manage published paths and question banks | No | No | No | Yes |

All registered account types, including recruiters, can use the Learning Hub. Candidate dashboard routes are restricted to candidates. Recruiters **do not automatically receive access** to candidates' private learning histories or practice scores.

## Public Page Structure

The Learning Hub is **not part of a dashboard layout**. It uses the public website navbar and footer.

**Main navigation:** `Home | Find Jobs | Companies | Learning Hub | About | Sign In`

The `/learning-hub` page includes:

1. **Hero:** Introduction with **Create My Learning Plan** and **Explore Learning Paths** actions.
2. **Explore Paths:** Cards showing topic, level, prerequisites, modules, and estimated duration.
3. **Learn With AI:** Explanation of personalized roadmap generation and in-app lessons.
4. **Skill Assessment:** Available assessment categories and supported question formats.
5. **How It Works:** Explore → Set Goals → Generate Plan → Learn → Assess → Improve.
6. **Benefits and CTA:** Encourage visitors to sign in and start learning.

Guests may browse path summaries and introductory previews. Starting a plan, enrolling, accessing full lessons, or taking a tracked assessment requires login. After authentication, users return safely to their originally selected action.

## Predefined Learning Paths

Initial proposed categories:

- HTML, CSS, and Web Development Fundamentals
- JavaScript Fundamentals and Advanced JavaScript
- React.js and Next.js
- Node.js, Express.js, and REST APIs
- MongoDB and Database Fundamentals
- MERN Stack Development
- Git, GitHub, SDLC, and Software Design Patterns
- Technical Interview Preparation
- AI API Integration and AI Application Development

**Path hierarchy:** `Learning Path → Modules → Lessons → Practice Activities → Assessments`

Each path includes learning objectives, prerequisites, difficulty, estimated duration, ordered modules, and completion criteria. Users can enroll directly or customize a personal copy without modifying the published source path.

## AI-Personalized Learning Plan

### Required Discovery Questions

Before generating a plan, AI gathers the following:

| Input | Required? | Example |
|---|---|---|
| Learning goal | Yes | Learn React.js |
| Existing skills | Yes | HTML, CSS, basic JavaScript |
| Current proficiency | Yes | Beginner / Intermediate / Advanced |
| Target outcome | Yes | Job preparation, project, interview, or general learning |
| Available study time | Yes | 8 hours per week |
| Preferred completion date | No | Within 8 weeks |
| Weak areas | No | Async JavaScript |
| Preferred language | No | English |
| Learning preference | No | Explanations, examples, practical exercises |
| Target job role | No | Frontend Developer |

The AI can ask contextual follow-up questions but should avoid repeating information already provided.

### Optional Diagnostic Assessment

After collecting the learner profile, AI may recommend a short diagnostic assessment to verify prerequisite knowledge. Users can choose **Take Skill Assessment** or **Skip Assessment & Continue**. Skipping does not block roadmap generation; self-reported proficiency remains unverified.

### Plan Generation and Review

Generated plans include:

- Plan title, learning goal, starting level, and expected outcomes
- Ordered modules and prerequisite relationships
- Lessons, practical activities, and knowledge checks
- Estimated time per module and weekly learning schedule
- Module assessments and final assessment milestone

Users can review, rename, change duration, adjust weekly hours, add optional topics, and regenerate selected sections before saving. Later revisions must preserve completed work and assessment history.

### Example: React Learning Roadmap

For a learner with basic JavaScript skills and two study hours per day:

| Week | Module | Topics |
|---|---|---|
| 1 | JavaScript Preparation | ES6+, promises, async/await |
| 2 | React Fundamentals | JSX, components, props |
| 3 | State and Events | `useState`, events, conditional rendering |
| 4 | React Hooks | `useEffect`, custom hooks |
| 5 | API Integration | Fetch, Axios, loading and errors |
| 6 | Application Architecture | Routing, Context API, component structure |
| 7 | Practical Project | Build a React application |
| 8 | Evaluation | Final assessment and revision |

The roadmap is an illustrative example, not a fixed guarantee of proficiency.

## In-App AI Learning Experience

Core lessons are delivered **inside SkillMatch AI**, not exclusively through external links.

Each lesson contains an introduction, learning objectives, AI-generated explanation, technical examples, step-by-step breakdown, practical use case, knowledge check, and summary.

A **lesson-specific AI assistant** can clarify concepts, explain code, give alternative examples, and generate practice questions using the current lesson and learner proficiency as context. Generated content must be validated, versioned where appropriate, and reportable when inaccurate. Displayed code must not be executed automatically.

## Skill Assessment System

### MVP Question Formats

| Format | Example | Evaluation |
|---|---|---|
| Multiple-choice question | Select the correct JavaScript statement | Server-side answer key |
| Code-output question | Predict the output of a code snippet | Server-side expected answer |
| Short written answer | Explain `let` versus `const` | Rubric-based AI-assisted evaluation |

Example code-output question:

```javascript
const numbers = [1, 2, 3];
console.log(numbers.map(n => n * 2));
```

**Expected output:** `[2, 4, 6]`

### Assessment Types

- **Diagnostic:** Optional, before plan generation.
- **Lesson Knowledge Check:** Short formative questions after a lesson.
- **Module Assessment:** Evaluates module objectives.
- **Standalone Skill Assessment:** Tests a chosen skill independently of a plan.
- **Final Path Assessment:** Evaluates learning outcomes at path completion.

### Assessment Workflow

`Select Assessment → Start Attempt → Answer Questions → Submit → Grade → View Results → Receive Learning Recommendations`

Objective questions are scored on the server. Short answers use a defined rubric and AI-assisted feedback. Results include total score, question-level explanations, topic-wise strengths and weaknesses, and suggested lessons. AI-evaluated responses must be labeled accordingly; practice scores are **not automatically verified hiring credentials**.

### Assessment Integrity

- Keep answer keys and grading rules on the server.
- Validate submissions and assessment ownership.
- Support question randomization and optional time limits.
- Store attempts and grading outcomes independently of learning progress.
- Do not execute arbitrary user-submitted code on the Express server.
- Keep Learning Hub practice assessments distinct from recruitment assessments.

## Candidate Dashboard — Assessment Tracking

**Private route:** `/dashboard/candidate/assessments`

Candidates must be authenticated and authorized to view their own assessment history.

### Overview Metrics

- Total attempts and completed assessments
- Average score and highest score
- Latest assessment result
- Skills assessed and weak topics
- Performance over time (basic history in MVP; advanced charts later)

### Assessment History

| Field | Description |
|---|---|
| Assessment | Name of test |
| Skill | Technology or topic |
| Type | Diagnostic, module, standalone, or final |
| Date | Submission date |
| Score | Achieved score |
| Status | Completed, pending evaluation, or interrupted |
| Action | View detailed result |

Detailed results show answers, explanations, AI feedback for short answers, topic-level performance, and recommended learning modules. Candidates can navigate from their dashboard back to the relevant Learning Hub lessons.

**Privacy:** Assessment data is private by default. Recruiters cannot browse candidate Learning Hub results without an explicitly defined permission and sharing mechanism.

## Primary User Journeys

### Public Discovery

`Visitor → /learning-hub → Browse Paths → View Details → Preview Learning Experience`

### AI Plan Creation

`Visitor → Create With AI → Sign In (if needed) → Skill & Goal Questions → Optional Diagnostic → Generate Plan → Review & Customize → Save → Learn`

### Learning and Assessment

`Open Lesson → Study AI Content → Ask AI Questions → Practice → Take Assessment → Review Feedback → Continue Learning`

### Candidate Assessment Tracking

`Candidate Login → Candidate Dashboard → Assessment Tracking → History → Detailed Results → Recommended Learning`

## Routes

| Route | Access | Purpose |
|---|---|---|
| `/learning-hub` | Public | Learning Hub landing page |
| `/learning-hub/paths` | Public | Browse predefined paths |
| `/learning-hub/paths/[id]` | Public | Path details and previews |
| `/learning-hub/create-plan` | Authenticated | AI plan generator |
| `/learning-hub/my-learning` | Authenticated | Saved learning plans |
| `/learning-hub/learn/[planId]/[lessonId]` | Authenticated | In-app lesson experience |
| `/learning-hub/assessments` | Public catalog | Browse assessment types |
| `/learning-hub/assessments/[id]/start` | Authenticated | Start tracked assessment |
| `/learning-hub/assessments/results/[attemptId]` | Authenticated owner | Personal assessment result |
| `/dashboard/candidate/assessments` | Candidate only | Assessment tracking |
| `/dashboard/candidate/assessments/[attemptId]` | Candidate owner | Detailed assessment history |

## Technical Architecture

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, Tailwind CSS, shadcn/ui |
| Backend | Node.js, Express.js |
| Database | MongoDB native driver |
| Authentication | Firebase Authentication |
| Backend verification | Firebase Admin SDK |
| AI | Gemini API, called server-side |
| Client data fetching | TanStack Query |
| Communication | RESTful APIs |

**Data flow:** `Next.js → Express API → Firebase Token Verification → MongoDB / AI Service → Validated Response`

AI-generated learning plans must follow a structured schema, with backend validation before storage. AI API keys remain server-side. Apply rate limits and token budgets to generation and chat endpoints.

### Proposed MongoDB Collections

| Collection | Purpose |
|---|---|
| `learning_paths` | Published path metadata |
| `learning_modules` | Ordered modules and prerequisites |
| `learning_lessons` | Lesson content and revisions |
| `user_learning_plans` | Enrollments and custom plans |
| `learning_progress` | Completion state |
| `user_skill_profiles` | Self-reported and assessed skills |
| `skill_assessments` | Test configurations |
| `assessment_questions` | Reviewed questions, answers, and rubrics |
| `assessment_attempts` | Responses, scores, feedback, status |
| `learning_plan_versions` | History of plan modifications |

Each assessment attempt should reference the authenticated user ID, assessment ID, type, skill, answers, score, topic breakdown, evaluation status, timestamps, and optional learning plan. Enforce ownership in every private API request.

### Proposed REST API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/learning/paths` | Browse published paths |
| GET | `/api/v1/learning/paths/:id` | View path details |
| POST | `/api/v1/learning/enrollments` | Enroll in a path |
| POST | `/api/v1/learning/plans/generate` | Generate AI roadmap |
| GET | `/api/v1/learning/my-plans` | Retrieve personal plans |
| PATCH | `/api/v1/learning/plans/:id` | Edit plan |
| POST | `/api/v1/learning/plans/:id/regenerate` | AI plan revision |
| GET | `/api/v1/learning/lessons/:id` | Retrieve lesson |
| POST | `/api/v1/learning/lessons/:id/ask` | Lesson-specific AI help |
| PATCH | `/api/v1/learning/progress` | Save progress |
| GET | `/api/v1/learning/assessments` | List assessments |
| POST | `/api/v1/learning/assessments/:id/start` | Create attempt |
| POST | `/api/v1/learning/attempts/:id/submit` | Submit answers |
| GET | `/api/v1/learning/attempts/:id/results` | Retrieve result |
| GET | `/api/v1/learning/my-assessments` | Personal assessment history |
| GET | `/api/v1/learning/my-assessments/summary` | Personal assessment metrics |

Admin management endpoints should be protected by role-based authorization.

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| LH-001 | Public standalone Learning Hub page | Must |
| LH-002 | Public navigation link and path previews | Must |
| LH-003 | Login gate for personalized learning actions | Must |
| LH-004 | Safe return to intended action after login | Must |
| LH-005 | Enrollment in predefined learning paths | Must |
| LH-006 | AI skill and goal questionnaire | Must |
| LH-007 | Optional AI-recommended diagnostic test | Must |
| LH-008 | Structured AI learning plan generation | Must |
| LH-009 | Plan review, customization, and saving | Must |
| LH-010 | In-app AI-generated technical lessons | Must |
| LH-011 | Lesson-specific AI assistant | Must |
| LH-012 | MCQ assessment support | Must |
| LH-013 | Code-output assessment support | Must |
| LH-014 | Short-answer assessment support | Must |
| LH-015 | Server-side objective grading | Must |
| LH-016 | Rubric-based AI feedback for short answers | Must |
| LH-017 | Persistent assessment attempts and results | Must |
| LH-018 | Learning progress and resumption | Must |
| LH-019 | Candidate dashboard assessment tracking | Must |
| LH-020 | Private detailed assessment history | Must |
| LH-021 | Separate practice from recruitment results | Must |
| LH-022 | Admin path, lesson, and question management | Must |
| LH-023 | Adaptive plan recommendations | Should |
| LH-024 | Learning recommendations from job skill gaps | Should |
| LH-025 | Advanced assessment trend charts | Should |
| LH-026 | Sandboxed coding challenges | Future |
| LH-027 | Certificates and verified badges | Future |

## MVP Delivery Scope

### Included

- Public Learning Hub landing page, path catalog, and previews
- Authentication gating and return-to-action flow
- Predefined path enrollment and progress tracking
- AI learner questionnaire and optional diagnostic test
- AI-generated roadmap creation and plan customization
- In-app AI lessons and contextual assistant
- MCQ, code-output, and short-answer assessments
- Objective grading and rubric-based AI feedback
- Assessment history and detailed result pages
- Candidate dashboard assessment tracking
- Basic progress statistics and improvement recommendations
- Admin management of paths, lessons, and questions

### Deferred

- Arbitrary code execution and live coding challenges
- Video production and instructor-led classes
- Certificates or verified professional credentials
- Advanced gamification and sophisticated performance analytics
- Automatic Hiring Fit Score changes from Learning Hub practice results

## Acceptance Criteria

- [ ] Guests can visit `/learning-hub` without logging in.
- [ ] The Learning Hub uses the public site layout, not a dashboard layout.
- [ ] Guests can browse published paths and previews.
- [ ] Protected actions prompt sign-in and resume afterward.
- [ ] All registered account types can use Learning Hub features.
- [ ] AI collects essential learner information before plan generation.
- [ ] Diagnostic assessment is recommended when appropriate and can be skipped.
- [ ] Generated plans contain valid modules, objectives, and time estimates.
- [ ] Users can review, customize, save, and resume plans.
- [ ] Users can study technical lessons within SkillMatch AI.
- [ ] AI assistant answers questions using current lesson context.
- [ ] MCQ, code-output, and short-answer assessments work end-to-end.
- [ ] Objective answers are graded server-side.
- [ ] Short answers receive rubric-based AI feedback.
- [ ] Results include topic-wise feedback and learning recommendations.
- [ ] Assessment history persists across sessions.
- [ ] Candidates can view their own history from the dashboard.
- [ ] Unauthorized users cannot access another person's records.
- [ ] Learning practice results are separate from formal hiring assessments.
- [ ] Administrators can manage learning content and assessments.

## Product Principle

**Explore publicly. Learn personally. Assess meaningfully. Track progress securely.**

The Learning Hub extends SkillMatch AI from discovering job opportunities to developing the technical skills needed to pursue them, while keeping personal learning records private and distinguishing practice performance from verified hiring evidence.
