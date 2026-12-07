// API auth / role-guard tests via Playwright request context.
// Logged-out calls must never return data: expect 401/403, never 200
// with data. Baselines recorded live 2026-12-07 (Phase 0 TC-20):
//   GET /api/auth/me            -> 401 {"error":"Not authenticated"}
//   GET /api/students           -> 401 {"error":"Not authenticated"}
//   GET /api/dashboard/summary  -> 401 {"error":"Not authenticated"}
//   GET /api/me                 -> 404 {"error":"Not found.","status":404}
//                                 (endpoint does not exist — recorded, not assumed)
//   GET /api/about              -> 200 public project marker (expected public)
import { apiGet, apiPost, expect, test } from '../src/fixtures/base';

test.describe('API auth — unauthenticated calls must not leak data', () => {
  test('TC-20a: GET /api/auth/me returns 401, no personal data', async ({ api }) => {
    const res = await apiGet(api, '/api/auth/me');
    expect(res.status()).toBe(401);
    const text = await res.text();
    expect(text).toContain('Not authenticated');
    expect(text).not.toMatch(/@|student|password/i);
  });

  test('TC-20b: GET /api/students returns 401, no student records', async ({ api }) => {
    const res = await apiGet(api, '/api/students');
    expect(res.status()).toBe(401);
    const text = await res.text();
    expect(text).not.toContain('students');
    expect(text.length).toBeLessThan(500);
  });

  test('TC-20c: GET /api/dashboard/summary returns 401', async ({ api }) => {
    const res = await apiGet(api, '/api/dashboard/summary');
    expect(res.status()).toBe(401);
  });

  test('TC-20d: GET /api/me is 404 (endpoint does not exist) — recorded baseline', async ({ api }) => {
    const res = await apiGet(api, '/api/me');
    expect(res.status()).toBe(404);
    const body = (await res.json()) as { error?: string; status?: number };
    expect(body.error).toBe('Not found.');
  });

  test('TC-20e: GET /api/about is the public marker and stays public', async ({ api }) => {
    const res = await apiGet(api, '/api/about');
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { project?: string; author?: string };
    expect(body.project).toBe('EduPredict');
    expect(body.author).toBe('Muhammad Shees');
  });

  test('TC-20f: POST /api/predict unauthenticated never returns a prediction', async ({ api }) => {
    const res = await apiPost(api, '/api/predict', {});
    // 401/403/404/405 are all acceptable "no" answers. A 200 here with a
    // prediction would be a data leak and must fail the test.
    expect([401, 403, 404, 405]).toContain(res.status());
    if (res.status() === 200) {
      const text = await res.text();
      expect(text).not.toMatch(/prediction|risk|dropout/i);
    }
  });

  test('TC-20g: GET /api/auth/register is not an open data endpoint', async ({ api }) => {
    const res = await apiGet(api, '/api/auth/register');
    // Registration is a POST flow; a GET must not return 200 with data.
    expect([401, 403, 404, 405]).toContain(res.status());
  });
});
