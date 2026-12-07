// Route guards — protected routes while logged out (Phase 0 TC-03, TC-12).
// Verified live 2026-12-07: every protected route renders the public
// landing page at the same URL while logged out. No redirect to a login
// URL, no data, no crash. These tests pin that behaviour for every
// role-gated route the bundle exposes.
import { expect, test } from '../src/fixtures/base';

const PROTECTED_ROUTES = [
  '/dashboard',
  '/students',
  '/predict',
  '/predict/cgpa',
  '/predict/field',
  '/predict/university',
  '/goals',
  '/messages',
  '/alerts',
  '/analytics/trend',
  '/analytics/correlations',
  '/model/metrics',
  '/admin/pending-users',
  '/data/ingest',
  '/system/stats',
] as const;

test.describe('Route guards — logged out', () => {
  for (const route of PROTECTED_ROUTES) {
    test(`TC-03/TC-12: ${route} shows the public landing, not app data`, async ({ page, landingPage }) => {
      await landingPage.goto(route);
      await landingPage.expectLoggedOutLanding();
      await expect(page).toHaveURL(new RegExp(`${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
      // No authenticated shell and no roster/student data anywhere.
      await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
    });
  }
});
