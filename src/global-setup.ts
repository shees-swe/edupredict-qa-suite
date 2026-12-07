// Global setup: warm up the Render free-tier backend before any test runs.
//
// EduPredict's Flask API sleeps after ~15 minutes idle. The first request
// after sleep takes 30–60s (measured 52s on 2026-12-07). Without a warm-up,
// the first test would fail on a cold backend and the failure would say
// nothing about the app. So we poll the public /api/about endpoint until it
// answers 200, log how long the wake-up took, and only then let tests run.
// If the backend never wakes inside the timeout, the run fails here with a
// clear message instead of producing a pile of misleading test failures.
import { API_BASE_URL, BACKEND_WARMUP_POLL_MS, BACKEND_WARMUP_TIMEOUT_MS } from './config';

async function warmUp(): Promise<void> {
  const started = Date.now();
  const deadline = started + BACKEND_WARMUP_TIMEOUT_MS;
  let attempt = 0;
  // Node's fetch honours the proxy env vars (NODE_USE_ENV_PROXY=1 in the VM).
  while (Date.now() < deadline) {
    attempt += 1;
    try {
      const res = await fetch(`${API_BASE_URL}/api/about`, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) {
        const body = (await res.json()) as { project?: string };
        const secs = ((Date.now() - started) / 1000).toFixed(1);
        console.log(
          `[globalSetup] Backend warm after ${secs}s (${attempt} attempt${attempt === 1 ? '' : 's'}): ` +
            `/api/about -> ${res.status}, project=${body.project ?? '?'}`,
        );
        return;
      }
      console.log(`[globalSetup] /api/about -> ${res.status}, retrying…`);
    } catch (err) {
      console.log(`[globalSetup] warm-up attempt ${attempt} failed (${(err as Error).message}), retrying…`);
    }
    await new Promise((resolve) => setTimeout(resolve, BACKEND_WARMUP_POLL_MS));
  }
  throw new Error(
    `[globalSetup] Backend did not answer /api/about within ${BACKEND_WARMUP_TIMEOUT_MS / 1000}s. ` +
      `The Render free tier may be down or still waking — not a test failure, a backend availability failure.`,
  );
}

export default warmUp;
