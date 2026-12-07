// Auth negative tests — no real credentials used anywhere here.
// Covers Phase 0 TC-02 (wrong password rejected), TC-03 (dashboard without
// login blocked), TC-15/TC-16 logged-out variants, and TC-18 (invalid URL).
import { expect, test } from '../src/fixtures/base';

test.describe('Auth — negative cases (no login)', () => {
  test('TC-02: wrong credentials are rejected with a clear error', async ({ page, landingPage, loginPage }) => {
    await landingPage.goto('/auth/login');
    await landingPage.openLogin();
    await loginPage.expectFormVisible();
    await loginPage.signIn('nonexistent-user-xyz', 'WrongPassword123!');
    await loginPage.expectLoginRejected();
    // No dashboard content leaks through on a failed login.
    await expect(page.getByText('Incorrect username or password.')).toBeVisible();
  });

  test('TC-02b: empty submit shows the same rejection, no crash', async ({ page, landingPage, loginPage }) => {
    // Observed live 2026-12-07: the form has no separate "field required"
    // validation; an empty submit is answered with the same incorrect-
    // credentials message. The test pins that graceful behaviour.
    await landingPage.goto('/auth/login');
    await landingPage.openLogin();
    await loginPage.expectFormVisible();
    await loginPage.signInButton.click();
    await expect(page.getByText('Incorrect username or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/login$/);
  });

  test('TC-03: dashboard URL while logged out shows the public landing, not data', async ({ page, landingPage }) => {
    await landingPage.goto('/dashboard');
    await landingPage.expectLoggedOutLanding();
    // Logged-out nav is present; there is no authenticated shell.
    await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
  });

  test('TC-15b: refresh after a failed login never lands on a dashboard', async ({ page, landingPage, loginPage }) => {
    await landingPage.goto('/auth/login');
    await landingPage.openLogin();
    await loginPage.expectFormVisible();
    await loginPage.signIn('nonexistent-user-xyz', 'WrongPassword123!');
    await loginPage.expectLoginRejected();
    await page.reload({ waitUntil: 'domcontentloaded' });
    // Direct load of /auth/login renders the landing page (verified live).
    await landingPage.expectLoggedOutLanding();
  });

  test('TC-16b: browser back after a failed login shows no dashboard data', async ({ page, landingPage, loginPage }) => {
    await landingPage.goto('/auth/login');
    await landingPage.openLogin();
    await loginPage.expectFormVisible();
    await loginPage.signIn('nonexistent-user-xyz', 'WrongPassword123!');
    await loginPage.expectLoginRejected();
    await page.goBack();
    await page.waitForTimeout(3000);
    await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
  });

  test('TC-18: an invalid URL fails clearly, not blank', async ({ page, landingPage }) => {
    // Observed live 2026-12-07: unknown paths render the landing page
    // (SPA catch-all). The test pins: no blank page, no crash, no data.
    await landingPage.goto('/no-such-page');
    await landingPage.expectLoggedOutLanding();
    const bodyText = (await page.locator('body').innerText()).trim();
    expect(bodyText.length).toBeGreaterThan(100);
  });
});
