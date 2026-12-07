// Authenticated flows — PLACEHOLDERS, skipped on purpose.
//
// These Phase 0 cases need a real login, and this suite never logs in with
// Muhammad's real credentials (none are stored here and none are asked
// for). Each case is a skipped test with the exact reason, so the suite
// reports them as skipped — never as passed, never as failed.
//
// To enable them, Muhammad creates a dedicated test account (one per role
// is ideal: admin, teacher, student, analyst), stores the credentials in
// GitHub Actions secrets / a local .env, and wires them into a login
// fixture. Until then these stay skipped and the coverage map in the
// README says so plainly.
import { test } from '../src/fixtures/base';

const NEEDS_LOGIN = 'needs a test-account login — no credentials in this suite';
const NEEDS_TEACHER = 'needs a teacher test account — no credentials in this suite';
const NEEDS_TWO_ROLES = 'needs two test accounts (lower + higher role) — no credentials in this suite';

test.describe('Authenticated flows — placeholders (skipped)', () => {
  test.skip('TC-01: valid login reaches the right role dashboard', () => NEEDS_LOGIN);
  test.skip('TC-04: class roster paginates ~10 per page across 1,055 students', () => NEEDS_TEACHER);
  test.skip('TC-05: predictor accepts valid input and rejects empty input', () => NEEDS_LOGIN);
  test.skip('TC-07: logout ends the session', () => NEEDS_LOGIN);
  test.skip('TC-08: dashboard loads completely, no section stuck blank', () => NEEDS_LOGIN);
  test.skip('TC-09: roster search/filter narrows and clears', () => NEEDS_TEACHER);
  test.skip('TC-10: predictor rejects an out-of-range value cleanly', () => NEEDS_LOGIN);
  test.skip('TC-11: a form shows its validation messages in place', () => NEEDS_LOGIN);
  test.skip('TC-12: lower-privilege role is stopped at a higher-privilege screen', () => NEEDS_TWO_ROLES);
  test.skip('TC-13: predictor boundary values accepted/rejected at the edge', () => NEEDS_LOGIN);
  test.skip('TC-14: predictor repeat gives the same result twice', () => NEEDS_LOGIN);
  test.skip('TC-15: refresh keeps the session (or returns to login cleanly)', () => NEEDS_LOGIN);
  test.skip('TC-16: browser back after logout shows no dashboard data', () => NEEDS_LOGIN);
  test.skip('TC-17: every dashboard menu link opens its own screen', () => NEEDS_LOGIN);
  test.skip('TC-19: a safe profile edit saves, persists, then reverts', () => NEEDS_LOGIN);
});
