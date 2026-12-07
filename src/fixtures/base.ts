// Shared fixtures: page objects + an API request helper with retries.
//
// The Render backend can drop a connection while it wakes (ECONNRESET was
// observed on 2026-12-07 even after warm-up), so API calls go through
// apiGet/apiPost, which retry a few times before giving up. A retry that
// still fails is a real failure, not a pass.
import { test as base, type APIRequestContext, type APIResponse } from '@playwright/test';
import { API_BASE_URL, API_RETRY_ATTEMPTS, API_RETRY_DELAY_MS } from '../config';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';

type Fixtures = {
  landingPage: LandingPage;
  loginPage: LoginPage;
  api: APIRequestContext;
};

async function withRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= API_RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      console.log(`[api] ${label} attempt ${attempt} failed: ${(err as Error).message}`);
      if (attempt < API_RETRY_ATTEMPTS) await new Promise((r) => setTimeout(r, API_RETRY_DELAY_MS));
    }
  }
  throw lastError;
}

export async function apiGet(
  request: APIRequestContext,
  path: string,
  headers?: Record<string, string>,
): Promise<APIResponse> {
  return withRetry(`GET ${path}`, () =>
    request.get(`${API_BASE_URL}${path}`, { headers, timeout: 60_000 }),
  );
}

export async function apiPost(
  request: APIRequestContext,
  path: string,
  data: Record<string, unknown>,
  headers?: Record<string, string>,
): Promise<APIResponse> {
  return withRetry(`POST ${path}`, () =>
    request.post(`${API_BASE_URL}${path}`, { data, headers, timeout: 60_000 }),
  );
}

export const test = base.extend<Fixtures>({
  landingPage: async ({ page }, use) => {
    await use(new LandingPage(page));
  },
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  api: async ({ request }, use) => {
    await use(request);
  },
});

export { expect } from '@playwright/test';
