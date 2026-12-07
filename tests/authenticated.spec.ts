// Authenticated teacher tests — TC-01, TC-04, TC-05, TC-07–11, TC-13–17, TC-19.
//
// Credentials: TEST_TEACHER_USERNAME / TEST_TEACHER_PASSWORD (env only,
// never hardcoded or logged). When either is absent every test skips with
// "test credentials not configured…" so CI stays green until the secrets
// exist. When present, login happens once via the API in beforeAll and the
// session cookie is restored into each test's context; beforeEach re-logs
// in if a logout test killed the session.
//
// Gate: the test teacher account must be admin-approved AND assigned a
// school/class. Unapproved → login 403s (beforeAll fails fast with a
// clear message). Approved but unassigned → the roster API 403s
// ("not assigned to a school or class") and the roster tests fail.
//
// Grounding (live bundle + backend, 2026-12-07): state-machine SPA, no
// router; teacher nav "Class roster" / "Predictors" / "Messages"; role
// label "Teaching"; sign out is a header button "Sign out"; roster
// footer "Showing X of Y", initial 25, "Show more" adds 25 (NOT
// ~10/page as the Phase 0 plan assumed); search matches ID or name with
// a 300 ms debounce; the CGPA predictor is a real <form> with native
// validation and the result "X.XX / 4.00". There is NO full-name/profile
// edit surface in the app (the full-name field lives in the register
// form only), so TC-19 is a change-password round-trip via the API:
// it sets a throwaway temp password, verifies it, and reverts in a
// finally block.
import { expect, test } from '../src/fixtures/base';
import { apiGet, apiPost } from '../src/fixtures/base';
import {
  ensureTeacherSession,
  getSessionCookieHeader,
  getTeacherCreds,
  hasTeacherCreds,
  loginTeacherViaApi,
  TEACHER_CREDS_MISSING_REASON,
} from '../src/fixtures/auth';
import { AppShell } from '../src/pages/AppShell';
import { LandingPage } from '../src/pages/LandingPage';
import { LoginPage } from '../src/pages/LoginPage';
import { PredictorsPage } from '../src/pages/PredictorsPage';
import { RosterPage } from '../src/pages/RosterPage';
import type { Page } from '@playwright/test';

function skipIfNoCreds(): void {
  test.skip(!hasTeacherCreds(), TEACHER_CREDS_MISSING_REASON);
}

test.beforeAll(async ({ request }) => {
  if (!hasTeacherCreds()) return;
  await loginTeacherViaApi(request);
});

test.beforeEach(async ({ request, context }) => {
  await ensureTeacherSession(request, context);
});

/** Open the app with a live teacher session; the roster is the default section. */
async function openApp(page: Page): Promise<AppShell> {
  const shell = new AppShell(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await shell.expectLoggedIn();
  return shell;
}

/** Submit the CGPA form and wait for the POST /predict/cgpa round-trip. */
async function submitCgpaAndWaitForResult(page: Page, predictors: PredictorsPage): Promise<number> {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/predict/cgpa') && r.request().method() === 'POST',
      { timeout: 30_000 },
    ),
    predictors.submitCgpa(),
  ]);
  expect(response.status()).toBe(200);
  await predictors.expectCgpaResult();
  return predictors.readPredictedGpa();
}

test('TC-01: valid login via the UI lands on the teacher dashboard', async ({ page, context }) => {
  skipIfNoCreds();
  const creds = getTeacherCreds();
  if (!creds) throw new Error('unreachable: credentials checked above');
  const landing = new LandingPage(page);
  const login = new LoginPage(page);
  const shell = new AppShell(page);
  const roster = new RosterPage(page);

  // Start logged out: the beforeEach session cookie must not be in play.
  await context.clearCookies();
  await landing.goto('/auth/login');
  await landing.expectLoggedOutLanding();
  await landing.openLogin();
  await login.expectFormVisible();
  await login.signIn(creds.username, creds.password);

  // Either the teacher shell appears, or the login is rejected with a
  // clear reason (pending approval → "awaiting admin approval").
  let outcome = 'waiting';
  for (let i = 0; i < 30; i += 1) {
    if (await shell.classRosterNav.isVisible()) {
      outcome = 'logged-in';
      break;
    }
    if (await page.getByText(/awaiting admin approval/i).isVisible()) {
      outcome = 'pending';
      break;
    }
    if (await login.errorMessage.isVisible()) {
      outcome = 'invalid';
      break;
    }
    await page.waitForTimeout(1000);
  }
  if (outcome === 'pending') {
    throw new Error(
      'Login rejected: the test teacher account is awaiting admin approval (403). ' +
        'Approve it in the admin panel and assign a school/class first.',
    );
  }
  if (outcome === 'invalid') {
    throw new Error(
      'Login rejected: "Incorrect username or password." — check TEST_TEACHER_USERNAME / TEST_TEACHER_PASSWORD.',
    );
  }
  expect(outcome).toBe('logged-in');

  await shell.expectLoggedIn();
  // The full name renders in three places (sidebar user card, header
  // user-menu trigger, header menu) — scope to the sidebar for one match.
  await expect(
    page.locator('aside').getByText('QA Test Teacher', { exact: true }),
  ).toBeVisible();
  await roster.expectLoaded();
});

test('TC-04: roster "Show more" loads 25 more students at a time', async ({ page }) => {
  skipIfNoCreds();
  const roster = new RosterPage(page);
  await openApp(page);
  await roster.expectLoaded();

  const first = await roster.readShowing();
  // Correction to the Phase 0 plan: the roster does NOT paginate ~10/page.
  // The live app shows 25 initially and "Show more" adds 25.
  expect(first.shown).toBe(25);
  expect(first.total).toBeGreaterThanOrEqual(1000);
  console.log(`[TC-04] roster total=${first.total}`);

  await roster.showMoreButton.click();
  await expect(roster.showingText).toHaveText(/Showing 50 of [\d,]+/);
  const second = await roster.readShowing();
  expect(second.shown).toBe(50);
  expect(second.total).toBe(first.total);
});

test('TC-05: roster Predict runs the dropout model; an empty missing-details form is rejected', async ({
  page,
}) => {
  skipIfNoCreds();
  const roster = new RosterPage(page);
  await openApp(page);
  await roster.expectLoaded();

  const row = await roster.findStudentWithMissingDetails(8);
  test.skip(row === -1, 'no student in the first 8 roster rows lacks age/gender');

  // Empty submit: native required validation blocks the form.
  await roster.runPredictionButton.click();
  const ageValid = await roster.predictionAgeInput.evaluate(
    (el) => (el as HTMLInputElement).validity.valid,
  );
  expect(ageValid).toBe(false);
  await roster.expectNoPredictionResult();

  // Valid details → a real prediction result.
  await roster.fillMissingDetailsAndPredict('20', 'Female');
  await roster.expectPredictionResult();
});

test('TC-07: sign out returns to the public landing page', async ({ page }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  const landing = new LandingPage(page);
  const roster = new RosterPage(page);
  await shell.signOut();
  await landing.expectLoggedOutLanding();
  await expect(shell.signOutButton).toHaveCount(0);
  await expect(roster.showingText).toHaveCount(0);
});

test('TC-08: teacher dashboard shows the class roster on landing', async ({ page }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  await shell.expectLoggedIn();
  const roster = new RosterPage(page);
  await roster.expectLoaded();
  for (const header of ['Student', 'Attendance', 'Avg score', 'GPA', 'Status']) {
    await expect(page.getByText(header, { exact: true }).first()).toBeVisible();
  }
  const { shown, total } = await roster.readShowing();
  expect(shown).toBe(25);
  expect(total).toBeGreaterThanOrEqual(1000);
});

test('TC-09: roster search by student ID narrows to one row; clearing restores the list', async ({
  page,
  api,
}) => {
  skipIfNoCreds();
  const roster = new RosterPage(page);
  await openApp(page);
  await roster.expectLoaded();

  // A real student ID from the API (the UI search matches ID or name).
  const header = getSessionCookieHeader();
  if (!header) throw new Error('No teacher session cookie available.');
  const res = await apiGet(api, '/api/students', { Cookie: header });
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { students?: Array<{ student_id?: string }> };
  const firstId = body.students?.[0]?.student_id;
  if (!firstId) {
    throw new Error(
      'GET /api/students returned no students — is the test teacher assigned a school/class?',
    );
  }

  await roster.search(firstId);
  await expect(roster.showingText).toHaveText('Showing 1 of 1');
  await roster.clearSearch();
  await expect(roster.showingText).toHaveText(/Showing 25 of [\d,]+/);
});

test('TC-10: CGPA predictor rejects an out-of-range attendance value (max 100)', async ({
  page,
}) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  const predictors = new PredictorsPage(page);
  await shell.gotoPredictors();
  await predictors.expectLoaded();
  await predictors.fillCgpa({ attendance_rate: '150' });
  await predictors.submitCgpa();
  const validity = await predictors.cgpaFieldValidity('attendance_rate');
  expect(validity.valid).toBe(false);
  await predictors.expectNoCgpaResult();
});

test('TC-11: CGPA predictor shows a validation message for an out-of-range GPA (max 4)', async ({
  page,
}) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  const predictors = new PredictorsPage(page);
  await shell.gotoPredictors();
  await predictors.expectLoaded();
  await predictors.fillCgpa({ previous_semester_gpa: '4.5' });
  await predictors.submitCgpa();
  const validity = await predictors.cgpaFieldValidity('previous_semester_gpa');
  expect(validity.valid).toBe(false);
  expect(validity.message).not.toBe('');
  await predictors.expectNoCgpaResult();
});

test('TC-12: teacher cannot reach the admin area (UI + API)', async ({ page, api }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  await shell.expectNoAdminNav();

  // The SPA has no router: an admin URL renders the teacher's default section.
  await page.goto('/admin/pending-users', { waitUntil: 'domcontentloaded' });
  await new RosterPage(page).expectLoaded();

  // The API enforces the same boundary: 403 Forbidden.
  const header = getSessionCookieHeader();
  if (!header) throw new Error('No teacher session cookie available.');
  const res = await apiGet(api, '/api/admin/pending-users', { Cookie: header });
  expect(res.status()).toBe(403);
  expect(await res.text()).toContain('Forbidden');
});

test('TC-13: CGPA predictor accepts boundary values (0 and the maxima)', async ({ page }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  const predictors = new PredictorsPage(page);
  await shell.gotoPredictors();
  await predictors.expectLoaded();

  // Upper boundary: every field at its maximum.
  await predictors.fillCgpa({
    attendance_rate: '100',
    avg_test_score: '100',
    assignments_submitted_pct: '100',
    study_hours_per_week: '60',
    previous_semester_gpa: '4',
    lms_login_frequency_per_week: '50',
  });
  const upper = await submitCgpaAndWaitForResult(page, predictors);
  expect(upper).toBeGreaterThanOrEqual(0);
  expect(upper).toBeLessThanOrEqual(4);

  // Lower boundary: attendance and GPA at 0.
  await predictors.fillCgpa({ attendance_rate: '0', previous_semester_gpa: '0' });
  const lower = await submitCgpaAndWaitForResult(page, predictors);
  expect(lower).toBeGreaterThanOrEqual(0);
  expect(lower).toBeLessThanOrEqual(4);
});

test('TC-14: same CGPA inputs give the same predicted GPA twice', async ({ page }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  const predictors = new PredictorsPage(page);
  await shell.gotoPredictors();
  await predictors.expectLoaded();
  // Defaults (75/70/75/10/3/5) — submit twice with no changes.
  const first = await submitCgpaAndWaitForResult(page, predictors);
  const second = await submitCgpaAndWaitForResult(page, predictors);
  expect(second).toBe(first);
});

test('TC-15: reload keeps the teacher logged in', async ({ page }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await shell.expectLoggedIn();
  await new RosterPage(page).expectLoaded();
  const login = new LoginPage(page);
  await expect(login.usernameInput).toHaveCount(0);
});

test('TC-16: after logout, going back does not restore the session', async ({ page }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  const landing = new LandingPage(page);

  // Two real history entries (the SPA has no router, so in-app nav
  // creates none): load the roster, then load another URL — the app
  // ignores the URL and shows the default section again.
  await page.goto('/predict', { waitUntil: 'domcontentloaded' });
  await new RosterPage(page).expectLoaded();
  await shell.gotoPredictors();
  await new PredictorsPage(page).expectLoaded();
  await shell.signOut();
  await landing.expectLoggedOutLanding();

  // Back to the previous entry. The app has no pageshow re-validation,
  // so a bfcache-restored document could still show the stale in-memory
  // view — reload to assert the session itself is dead, not the cache.
  await page.goBack({ waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await landing.expectLoggedOutLanding();
  await expect(shell.signOutButton).toHaveCount(0);
});

test('TC-17: teacher nav switches between roster, predictors and messages', async ({ page }) => {
  skipIfNoCreds();
  const shell = await openApp(page);
  const roster = new RosterPage(page);
  const predictors = new PredictorsPage(page);

  await shell.gotoRoster();
  await roster.expectLoaded();

  await shell.gotoPredictors();
  await predictors.expectLoaded();

  await shell.gotoMessages();
  await expect(page.getByText('No conversations yet', { exact: true })).toBeVisible();
});

test('TC-19: change password round-trip via the API (no profile edit exists in the app)', async ({
  api,
}) => {
  // No full-name/profile edit surface exists in the app: the only
  // full-name field is in the register form, and there is no PATCH /me.
  // The safe, self-reverting profile/security edit is a password
  // round-trip: current → throwaway temp → verify → revert → verify.
  // The temp password is generated per run, never logged, and the
  // revert runs in a finally block so the account is never left changed.
  skipIfNoCreds();
  const creds = getTeacherCreds();
  if (!creds) throw new Error('unreachable: credentials checked above');
  const header = getSessionCookieHeader();
  if (!header) throw new Error('No teacher session cookie available.');

  const tempPassword = `Temp${Date.now()}A1`;
  let changed = false;
  try {
    const changeRes = await apiPost(
      api,
      '/api/auth/change-password',
      { current_password: creds.password, new_password: tempPassword },
      { Cookie: header },
    );
    expect(changeRes.status()).toBe(200);
    changed = true;

    // The temp password works (fresh API login).
    const tempLogin = await apiPost(api, '/api/auth/login', {
      username: creds.username,
      password: tempPassword,
    });
    expect(tempLogin.status()).toBe(200);
  } finally {
    if (changed) {
      const revertRes = await apiPost(
        api,
        '/api/auth/change-password',
        { current_password: tempPassword, new_password: creds.password },
        { Cookie: header },
      );
      expect(revertRes.status()).toBe(200);
    }
  }

  // The original password works again.
  const origLogin = await apiPost(api, '/api/auth/login', {
    username: creds.username,
    password: creds.password,
  });
  expect(origLogin.status()).toBe(200);
});
