import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The logged-in app shell (sidebar nav + header). Present for every role
 * after a successful login; the nav labels change per role.
 *
 * Teacher nav (verified from the live bundle): "Class roster",
 * "Predictors", "Messages" — all in the <aside> sidebar. The header
 * carries the role breadcrumb ("Teaching" for a teacher). The "Sign out"
 * control is an icon button in the SIDEBAR footer (aria-label
 * "Sign out"), NOT in the header: the header only has a "Sign out"
 * dropdown menu item, which is a hidden menuitem until the user menu
 * opens, so a header-scoped button locator can never match it. Scoped
 * to aside/header so the mobile drawer (unmounted while closed) can
 * never cause strict-mode collisions.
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
    // Sign out is the icon button in the sidebar footer (aria-label
    // "Sign out"). It is NOT in the header — the header's "Sign out" is
    // a dropdown menu item, hidden until the user menu opens, and its
    // role is menuitem, not button. Header-scoping this locator was the
    // run #4 failure: every authenticated test timed out here (15 s)
    // even though login had succeeded and the nav was visible.
    this.signOutButton = page
      .locator('aside')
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
    // Sign-out only lands on the public page after POST /auth/logout
    // resolves; a cold backend can take ~50 s, so wait for the shell
    // itself to disappear instead of assuming it is instant (run #5:
    // TC-07/TC-16 timed out waiting for the landing hero right after
    // the click).
    await expect(this.classRosterNav).toHaveCount(0, { timeout: 60_000 });
  }

  /** Teacher must never see admin-only nav entries. */
  async expectNoAdminNav(): Promise<void> {
    for (const label of ['Student register', 'Feedback queue', 'Governance']) {
      await expect(this.page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
    }
  }
}
