import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The logged-in app shell (sidebar nav + header). Present for every role
 * after a successful login; the nav labels change per role.
 *
 * Teacher nav (verified from the live bundle): "Class roster",
 * "Predictors", "Messages". The sidebar is the <aside>; the header
 * carries the role label ("Teaching" for a teacher) and the "Sign out"
 * icon button. Scoped to aside/header so the mobile drawer (unmounted
 * while closed) can never cause strict-mode collisions.
 */
export class AppShell {
  readonly page: Page;
  readonly classRosterNav: Locator;
  readonly predictorsNav: Locator;
  readonly messagesNav: Locator;
  readonly signOutButton: Locator;
  readonly roleLabel: Locator;

  constructor(page: Page) {
    this.page = page;
    this.classRosterNav = page.locator('aside').getByRole('button', { name: 'Class roster', exact: true });
    this.predictorsNav = page.locator('aside').getByRole('button', { name: 'Predictors', exact: true });
    this.messagesNav = page.locator('aside').getByRole('button', { name: 'Messages', exact: true });
    this.signOutButton = page
      .locator('header')
      .getByRole('button', { name: 'Sign out', exact: true });
    this.roleLabel = page.locator('header').getByText('Teaching', { exact: true });
  }

  /** Logged-in teacher shell: all three nav items + role label + sign out. */
  async expectLoggedIn(): Promise<void> {
    await expect(this.classRosterNav).toBeVisible();
    await expect(this.predictorsNav).toBeVisible();
    await expect(this.messagesNav).toBeVisible();
    await expect(this.roleLabel).toBeVisible();
    await expect(this.signOutButton).toBeVisible();
  }

  async gotoRoster(): Promise<void> {
    await this.classRosterNav.click();
  }

  async gotoPredictors(): Promise<void> {
    await this.predictorsNav.click();
  }

  async gotoMessages(): Promise<void> {
    await this.messagesNav.click();
  }

  async signOut(): Promise<void> {
    await this.signOutButton.click();
  }

  /** Teacher must never see admin-only nav entries. */
  async expectNoAdminNav(): Promise<void> {
    for (const label of ['Student register', 'Feedback queue', 'Governance']) {
      await expect(this.page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
    }
  }
}
