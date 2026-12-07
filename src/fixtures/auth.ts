import type { APIRequestContext, BrowserContext } from '@playwright/test';
import { API_BASE_URL } from '../config';
import { apiGet, apiPost } from './base';

/**
 * Teacher-account auth for the authenticated test suite.
 *
 * Credentials come from the environment only:
 *   TEST_TEACHER_USERNAME / TEST_TEACHER_PASSWORD
 * They are never hardcoded, never logged, and never written to disk.
 * When either variable is absent the authenticated tests skip (see
 * skipIfNoCreds() in tests/authenticated.spec.ts) so CI stays green
 * until the secrets exist.
 *
 * Session model: login once via the API in beforeAll, cache the Flask
 * session cookie, and restore it into each test's browser context.
 * beforeEach verifies the cached session with GET /api/auth/me and
 * re-logs in if a logout test killed it (self-healing). Total logins
 * per run stay well under the 10/min rate limit.
 *
 * Gate: the test account must be admin-approved AND assigned a
 * school/class, otherwise login 403s (pending) or the roster 403s
 * ("not assigned to a school or class").
 */

export const TEACHER_CREDS_MISSING_REASON =
  'test credentials not configured (set TEST_TEACHER_USERNAME and TEST_TEACHER_PASSWORD)';

export function hasTeacherCreds(): boolean {
  return Boolean(process.env.TEST_TEACHER_USERNAME && process.env.TEST_TEACHER_PASSWORD);
}

export function getTeacherCreds(): { username: string; password: string } | null {
  const username = process.env.TEST_TEACHER_USERNAME;
  const password = process.env.TEST_TEACHER_PASSWORD;
  if (!username || !password) return null;
  return { username, password };
}

export interface SessionCookie {
  name: string;
  value: string;
  /** "name=value" header value for API calls. */
  header: string;
}

/** Module-level cache: one login per worker, refreshed on 401. */
let cachedCookie: SessionCookie | null = null;

export function getSessionCookieHeader(): string | null {
  return cachedCookie ? cachedCookie.header : null;
}

function parseSetCookie(header: string | undefined): SessionCookie | null {
  if (!header) return null;
  // Flask sets a single session cookie: "session=<value>; Path=/; HttpOnly; ..."
  const pair = header.split(';')[0].trim();
  const eq = pair.indexOf('=');
  if (eq <= 0) return null;
  return { name: pair.slice(0, eq), value: pair.slice(eq + 1), header: pair };
}

/**
 * Log the test teacher in through POST /api/auth/login and cache the
 * session cookie. Throws a descriptive error on 403 (account pending
 * approval) or 401 (bad credentials) — fail fast, never a silent skip.
 */
export async function loginTeacherViaApi(request: APIRequestContext): Promise<SessionCookie> {
  const creds = getTeacherCreds();
  if (!creds) {
    throw new Error(`Cannot log in: ${TEACHER_CREDS_MISSING_REASON}.`);
  }
  const res = await apiPost(request, '/api/auth/login', {
    username: creds.username,
    password: creds.password,
  });
  if (res.status() === 403) {
    throw new Error(
      'Test-account login rejected (403): the test teacher account is awaiting admin approval. ' +
        'Approve it in the admin panel and assign a school/class first.',
    );
  }
  if (res.status() !== 200) {
    throw new Error(
      `Test-account login failed (HTTP ${res.status()}) — check TEST_TEACHER_USERNAME / TEST_TEACHER_PASSWORD.`,
    );
  }
  const cookie = parseSetCookie(res.headers()['set-cookie']);
  if (!cookie) {
    throw new Error('Login succeeded but no session cookie was set — cannot restore the session.');
  }
  cachedCookie = cookie;
  return cookie;
}

/**
 * Ensure the browser context carries a live teacher session cookie.
 * Verifies via GET /api/auth/me; re-logs in if a logout test killed it.
 * No-op when no credentials are configured (tests skip themselves).
 */
export async function ensureTeacherSession(
  request: APIRequestContext,
  context: BrowserContext,
): Promise<void> {
  if (!hasTeacherCreds()) return;
  if (!cachedCookie) {
    await loginTeacherViaApi(request);
  } else {
    const check = await apiGet(request, '/api/auth/me', { Cookie: cachedCookie.header });
    if (check.status() === 401) {
      cachedCookie = null;
      await loginTeacherViaApi(request);
    } else if (check.status() !== 200) {
      throw new Error(
        `Session check failed (HTTP ${check.status()}) — cannot verify the test-account session.`,
      );
    }
  }
  const cookie = cachedCookie;
  if (!cookie) throw new Error('No teacher session cookie available after login.');
  const host = new URL(API_BASE_URL).hostname;
  await context.addCookies([
    {
      name: cookie.name,
      value: cookie.value,
      domain: host,
      path: '/',
      secure: true,
      httpOnly: true,
      sameSite: 'None',
    },
  ]);
}
