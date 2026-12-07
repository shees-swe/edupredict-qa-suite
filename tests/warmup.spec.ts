// Warm-up / cold-start behaviour (Phase 0, TC-06).
//
// The Render free-tier backend sleeps after ~15 min idle; the first request
// after sleep takes 30–60s (52s measured 2026-12-07). globalSetup already
// waited for /api/about to answer, so this spec re-checks the public
// endpoint and records the timing — it is the interview story for
// "how do you test against a sleeping free-tier backend".
import { apiGet, expect, test } from '../src/fixtures/base';

test.describe('Backend warm-up (TC-06)', () => {
  test('public /api/about answers 200 with the project marker', async ({ api }) => {
    const started = Date.now();
    const res = await apiGet(api, '/api/about');
    const ms = Date.now() - started;
    expect(res.status(), 'expected /api/about to answer 200 after warm-up').toBe(200);
    const body = (await res.json()) as { project?: string; author?: string };
    expect(body.project).toBe('EduPredict');
    expect(body.author).toBe('Muhammad Shees');
    // The warm-up call is fast because globalSetup already woke the backend.
    // If this ever takes >30s, the backend slept again mid-run — worth knowing.
    console.log(`[warmup] /api/about answered in ${ms}ms`);
    expect(ms).toBeLessThan(60_000);
  });
});
