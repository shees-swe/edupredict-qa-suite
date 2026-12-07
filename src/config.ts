// Shared configuration for the EduPredict QA suite.
// Override with environment variables in CI or on a dev machine.
export const FRONTEND_BASE_URL =
  process.env.EDUPREDICT_FRONTEND_URL ?? 'https://edupredict-blue.vercel.app';
export const API_BASE_URL =
  process.env.EDUPREDICT_API_URL ?? 'https://edupredict-x3a4.onrender.com';

// How long globalSetup waits for the sleeping Render backend to answer.
export const BACKEND_WARMUP_TIMEOUT_MS = 180_000;
export const BACKEND_WARMUP_POLL_MS = 5_000;

// Retries for individual API calls that can drop while the backend wakes.
export const API_RETRY_ATTEMPTS = 3;
export const API_RETRY_DELAY_MS = 10_000;
