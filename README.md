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
route guards, and API auth/role guards — plus a warm-up strategy for a
sleeping free-tier backend, which is itself a real-world interview story.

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
| Valid login, roster pagination, predictors, logout, session, profile edit (TC-01, 04, 05, 07–11, 13–17, 19) | `tests/authenticated.placeholder.spec.ts` | ⏸️ skipped — needs test-account credentials |

**Honest rule:** a test that needs a login is `test.skip`, never a fake
pass. No real credentials exist in this repo, and none are asked for here.
To enable the placeholders, create a dedicated test account per role
(admin / teacher / student / analyst), store the credentials as GitHub
Actions secrets or a local `.env` (never committed), and wire them into a
login fixture.

## Latest run (2026-12-07, this VM)

`npx playwright test` — **29 passed, 15 skipped, 0 failed** (1.1 min, final
clean run; HTML report in `playwright-report/`).

- Warm-up: backend answered `/api/about` in 342 ms (already warm from
  globalSetup; cold start measured at ~52 s on first wake).
- Auth negative (TC-02, TC-02b, TC-03, TC-15b, TC-16b, TC-18): all pass.
- Route guards (15 protected routes): all pass.
- API auth (TC-20a–g): all pass. TC-20g needed one retry after an
  `ECONNRESET` while the backend was waking — the retry helper exists
  for exactly this.
- Authenticated flows (TC-01, 04, 05, 07–11, 13–17, 19): skipped, need
  test-account credentials.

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
src/pages/                  Page Objects: LandingPage, LoginPage
src/fixtures/base.ts        fixtures + apiGet/apiPost with retry
tests/                      warmup, auth-negative, route-guards, api-auth,
                            authenticated.placeholder (skipped)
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
  teachers, or any live data. Negative auth tests only.
