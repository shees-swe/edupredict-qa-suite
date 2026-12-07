// EduPredict QA suite — Playwright configuration.
// Live target: https://edupredict-blue.vercel.app (frontend)
//             https://edupredict-x3a4.onrender.com (API, Render free tier — sleeps after ~15 min idle)
//
// The Render backend needs a warm-up before API-backed content responds
// (cold start measured at ~52s on 2026-12-07). globalSetup polls /api/about
// until the backend answers, so tests never mistake a sleeping backend for
// a failure. Workers are kept at 1 on purpose: one warm backend, serial
// requests, no self-inflicted cold-start flakiness.
import { defineConfig, devices } from '@playwright/test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { API_BASE_URL, FRONTEND_BASE_URL } from './src/config';

// --- Browser binary -------------------------------------------------------
// In this sandbox VM the Playwright Chromium build lives at
// ~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome. Prefer it when
// present; otherwise fall back to Playwright's bundled browser (the normal
// path on a dev PC after `npx playwright install chromium`). Override with
// PLAYWRIGHT_CHROMIUM_EXECUTABLE.
function resolveChromiumExecutable(): string | undefined {
  const override = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  if (override && fs.existsSync(override)) return override;
  const cached = path.join(os.homedir(), '.cache', 'ms-playwright', 'chromium-1248', 'chrome-linux64', 'chrome');
  if (fs.existsSync(cached)) return cached;
  return undefined;
}

// --- Proxy ----------------------------------------------------------------
// On a normal PC no proxy is needed and none is used. Inside this sandbox VM
// Chromium cannot tunnel through the egress proxy directly, so the suite
// honours PLAYWRIGHT_PROXY (e.g. http://127.0.0.1:18080 — see
// scripts/vm-forward-proxy.mjs). As a fallback it also parses HTTPS_PROXY /
// https_proxy (server + credentials) for environments where Chromium can
// use the egress proxy directly. No credential is ever hard-coded here.
function resolveProxy(): { server: string; username?: string; password?: string } | undefined {
  const direct = process.env.PLAYWRIGHT_PROXY;
  if (direct) return { server: direct };
  const fromEnv = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (!fromEnv) return undefined;
  try {
    const u = new URL(fromEnv);
    const proxy: { server: string; username?: string; password?: string } = { server: u.origin };
    if (u.username) proxy.username = decodeURIComponent(u.username);
    if (u.password) proxy.password = decodeURIComponent(u.password);
    return proxy;
  } catch {
    return undefined;
  }
}

const chromiumExecutable = resolveChromiumExecutable();
const proxy = resolveProxy();

export default defineConfig({
  testDir: './tests',
  globalSetup: './src/global-setup.ts',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 1,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: FRONTEND_BASE_URL,
    navigationTimeout: 60_000,
    actionTimeout: 15_000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    // `use.proxy` applies to BOTH the browser and the API request context
    // (the `request` fixture). Putting it under launchOptions would leave
    // API calls without a proxy in this VM, and they would fail to connect.
    ...(proxy ? { proxy } : {}),
    launchOptions: {
      ...(chromiumExecutable ? { executablePath: chromiumExecutable } : {}),
      args: ['--no-sandbox', '--ignore-certificate-errors'],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // API base is exposed to tests through the config module, not here.
  metadata: { apiBaseUrl: API_BASE_URL },
});
