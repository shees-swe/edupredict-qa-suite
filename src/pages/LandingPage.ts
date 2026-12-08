// Landing page (public, logged-out view) — Page Object.
// When logged out, every route of the app renders this landing page:
// the hero "Spot at-risk students before it's too late.", the nav with
// "Log in" / "Get started", and role cards. There is no redirect to a
// login URL; the app stays on the requested path and shows public content.
import { expect, type Locator, type Page } from '@playwright/test';

export class LandingPage {
  readonly page: Page;
  readonly heroHeading: Locator;
  readonly loginNavButton: Locator;
  readonly getStartedButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heroHeading = page.getByText('Spot at-risk students', { exact: false }).first();
    this.loginNavButton = page.getByRole('button', { name: 'Log in', exact: true }).first();
    this.getStartedButton = page.getByRole('button', { name: 'Get started', exact: true }).first();
  }

  async goto(path = '/'): Promise<void> {
    await this.page.goto(path, { waitUntil: 'domcontentloaded' });
  }

  /** Logged-out state: the public landing page is showing, no app shell. */
  async expectLoggedOutLanding(): Promise<void> {
    // The landing render can be slow after sign-out (cold backend on
    // the logout call), so allow longer than the default 15 s.
    await expect(this.heroHeading).toBeVisible({ timeout: 30_000 });
    await expect(this.loginNavButton).toBeVisible({ timeout: 30_000 });
  }

  /** Open the sign-in form from the nav. */
  async openLogin(): Promise<void> {
    await this.loginNavButton.click();
  }
}
