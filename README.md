# EduPredict QA Suite

Playwright + TypeScript automated tests for **EduPredict** — Student Dropout
Risk & Academic Analytics, by Muhammad Shees. The suite runs against the
**live** site (not a local build), because testing your own shipped product
is the strongest junior QA story there is.

- Frontend: https://edupredict-blue.vercel.app
- API: https://edupredict-x3a4.onrender.com (Render free tier — sleeps after ~15 min idle)

## What this proves

The suite is the Phase 1 proof artifact of the QA automation track
(`~/workspace/qa-track/PLAN.md`, Phase 0 test cases TC-01–TC-20). It
checks the live app the way a QA automation engineer would: negative auth,
route guards, API auth/role guards, and the authenticated teacher flows —
plus a warm-up strategy for a sleeping free-tier backend, which is itself
a real-world interview story.

## Coverage map

| Area | Spec file | Status |
|---|---|---|
| Backend warm-up / cold start (TC-06) | `tests/warmup.spec.ts` | ✅ runnable |
| Wrong credentials rejected (TC-02) | `tests/auth-negative.spec.ts` | ✅ runnable |
| Empty submit handled gracefully (TC-02b) | `tests/auth-negative.spec.ts` | ✅ runnable |
| Dashboard without login blocked (TC-03) | `tests/auth-negative.spec.ts` | ✅ runnable |
| Refresh / back after failed login (TC-15b/16b) | `tests/auth-negative.spec.ts` | ✅ runnable |
| Invalid URL fails clearly (TC-18) | `tests/auth-negative.spec.ts` | ✅ runnable |
| Protected routes logged out (TC-03/TC-12) | `tests/route-guards.spec.ts` | ✅ runnable |
| API unauthenticated: no data leak (TC-20) | `tests/api-auth.spec.ts` | ✅ runnable |
| Valid login, roster, predictors, logout, session, role checks, change-password round-trip (TC-01, 04, 05, 07–11, 13–17, 19) | `tests/authenticated.spec.ts` | ✅ implemented — skips until credentials exist (see below) |

**Honest rule:** a test that needs a login is `test.skip`, never a fake
pass. No real credentials exist in this repo, and none are asked for here.
The authenticated tests read `TEST_TEACHER_USERNAME` /
`TEST_TEACHER_PASSWORD` from the environment only (never hardcoded,
never logged). When either is absent, each test skips with
"test credentials not configured (set TEST_TEACHER_USERNAME and
TEST_TEACHER_PASSWORD)" and CI stays green. When present, login happens
once via the API in `beforeAll` and the session cookie is restored into
each test's browser context; `beforeEach` re-logs in if a logout test
killed the session.

### Enabling the authenticated tests

1. Approve the test teacher account (`qa-teacher`) in the EduPredict
   admin panel **and assign it a school/class** — approval alone is not
   enough: an approved-but-unassigned teacher gets `403 "Your account is
   not assigned to a school or class"` from the roster API.
2. Add the two secrets to the repo (Settings → Secrets and variables →
   Actions): `TEST_TEACHER_USERNAME`, `TEST_TEACHER_PASSWORD`. CI passes
   them as env vars; locally, export them in your shell (never commit a
   `.env` with real values).

## Latest run (2026-12-07 evening, this VM)

`npx playwright test` — **29 passed, 15 skipped, 0 failed** (1.6 min);
`npm run typecheck` clean. The 15 skipped are the authenticated tests in
`tests/authenticated.spec.ts` (no credentials configured in this run) —
each skips with the reason "test credentials not configured (set
TEST_TEACHER_USERNAME and TEST_TEACHER_PASSWORD)", verified in the JSON
report. Once the test account is approved + assigned and the two secrets
exist, the same command runs all 44 tests for real.

- Warm-up: backend answered `/api/about` in 625 ms (already warm from
  globalSetup; cold start measured at ~52 s on first wake).
- Auth negative (TC-02, TC-02b, TC-03, TC-15b, TC-16b, TC-18): all pass.
- Route guards (15 protected routes): all pass.
- API auth (TC-20a–g): all pass. TC-20g needed one retry after an
  `ECONNRESET` while the backend was waking — the retry helper exists
  for exactly this.
- Authenticated flows (TC-01, 04, 05, 07–11, 13–17, 19): implemented,
  skipped in this run (no credentials).

Flakiness note: one intermediate run showed 2 failures
(`net::ERR_TIMED_OUT` at navigation on `/analytics/trend` and
`/analytics/correlations` — the page never loaded, a VM proxy stall, not
an app failure). Both tests passed in the runs before and after. If a
future run shows the same signature, suspect the network first.

## Verified live behaviour (2026-12-07)

These are facts the suite pins down, observed against the live site:

- Wrong credentials → inline `Incorrect username or password.`, URL stays
  on `/auth/login`, no dashboard access.
- Empty submit → the same message; the form has no separate "field
  required" validation.
- Direct load of `/auth/login` renders the landing page; the sign-in form
  appears only after clicking **Log in** in the nav.
- Every protected route (`/dashboard`, `/students`, `/predict`, …) renders
  the public landing page while logged out — no redirect, no data, no
  crash. Unknown paths do the same (SPA catch-all).
- `GET /api/auth/me`, `/api/students`, `/api/dashboard/summary` while
  logged out → `401 {"error":"Not authenticated"}` — no data.
- `GET /api/me` → `404 {"error":"Not found."}` — the endpoint does not
  exist (recorded baseline, not assumed).
- `GET /api/about` → `200` public project marker.
- Render cold start measured at ~52s; the suite warms the backend in
  `globalSetup` before asserting anything.
- The app is a state-machine SPA with **no router**: URLs do not drive
  sections; the teacher's default section is the class roster.
- Teacher nav is **Class roster / Predictors / Messages**, role label
  **Teaching**; sign out is a sidebar button **Sign out** (the header's
  "Sign out" is a hidden dropdown menu item, not a button).
- Roster: search matches student ID or name (300 ms debounce); footer
  **"Page X of Y · N students"**, **25 rows per page with Previous/Next
  pagination** — "Showing X of Y" and "Show more" live only in the
  admin view, not the teacher roster (run #5 correction).
- The CGPA predictor is a real `<form>` with native validation: an
  out-of-range value (attendance 150, GPA 4.5) is blocked with a
  validation message and no result; boundary values (0 and the maxima)
  are accepted; identical inputs give an identical predicted GPA.
  The predictors page defaults to the "Field & college" tab, so the
  CGPA tab must be clicked before the card exists.
- There is **no full-name/profile edit surface** in the app (the
  full-name field lives in the register form only; no PATCH /me), so
  TC-19 is a change-password round-trip via the API instead — it sets a
  throwaway temp password, verifies it, and reverts, so the account is
  never left changed.
- Login with an unapproved account → `403 "Your account is awaiting
  admin approval."`; an approved-but-unassigned teacher gets `403 "Your
  account is not assigned to a school or class"` from `/api/students`.
- `GET /api/students` returns `{"students": [...], "count": N}`.

## How to run

```bash
npm install
npx playwright install chromium   # first time only, on your PC
npm test                          # headless run, HTML report
npm run report                    # open the last HTML report
npm run typecheck                 # TypeScript check
```

Environment overrides:

```bash
EDUPREDICT_FRONTEND_URL=https://edupredict-blue.vercel.app \
EDUPREDICT_API_URL=https://edupredict-x3a4.onrender.com \
npx playwright test
```

CI: `.github/workflows/playwright.yml` runs the suite on push, pull
request, and weekly (Mondays 09:00 PKT). **Note:** workflow files must be
committed by Muhammad himself — the GitHub App cannot write them.

## Running inside this sandbox VM (not needed on a normal PC)

Chromium in this VM cannot tunnel through the egress proxy directly, so a
tiny local forward proxy is bundled for that environment only:

```bash
node scripts/vm-forward-proxy.mjs &   # listens on 127.0.0.1:18080
PLAYWRIGHT_PROXY=http://127.0.0.1:18080 npm test
```

It stores and sends no credentials. On Muhammad's PC, skip this entirely
— the suite talks to the live site directly.

## Layout

```
playwright.config.ts        baseURL, timeouts, retries (1), workers (1), HTML reporter
src/config.ts               URLs, warm-up and retry tuning
src/global-setup.ts         polls /api/about until the Render backend wakes
src/pages/                  Page Objects: LandingPage, LoginPage, AppShell,
                            RosterPage, PredictorsPage
src/fixtures/base.ts        fixtures + apiGet/apiPost with retry (optional headers)
src/fixtures/auth.ts        teacher credentials (env only), API login, session
                            cookie cache + self-healing restore
tests/                      warmup, auth-negative, route-guards, api-auth,
                            authenticated (TC-01, 04, 05, 07–11, 13–17, 19)
.github/workflows/          Playwright CI
scripts/vm-forward-proxy.mjs VM-only Chromium proxy helper
```

## Design notes

- **Page Object Model** — locators live in `src/pages`, tests read like
  test cases.
- **Serial workers (1)** — one warm backend, no self-inflicted cold-start
  flakiness from parallel requests.
- **Retries (1)** — Render free tier drops connections while waking;
  a retry that still fails is a real failure.
- **Screenshot on failure, trace on first retry, HTML report** — the
  artefacts an interviewer expects to see.
- **Read-only probing** — the suite never creates accounts, students,
  teachers, or any live data. Negative auth tests only. The one exception
  is TC-19, which changes the test account's own password and reverts it
  in a `finally` block, verifying the original password works again.
- **One API login per run** — the authenticated suite logs in once in
  `beforeAll`, caches the Flask session cookie, and restores it per test;
  `beforeEach` re-logs in only if a logout test killed the session
  (self-healing, well under the 10/min login rate limit).
