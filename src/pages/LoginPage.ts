// Sign-in form — Page Object.
//
// Navigation model, verified live 2026-12-07: a direct load of
// /auth/login renders the landing page, NOT the form. The form appears only
// after clicking "Log in" in the nav (the URL stays /auth/login). So every
// login test must open the form through LandingPage.openLogin() and wait
// for the username field — never assume the form is there on page load.
//
// Observed behaviour, 2026-12-07:
// - Wrong credentials -> inline text "Incorrect username or password.",
//   URL stays /auth/login, no dashboard access (TC-02).
// - Empty submit -> the same "Incorrect username or password." message;
//   the form has no separate client-side "field required" validation.
import { expect, type Locator, type Page } from '@playwright/test';

export const LOGIN_ERROR_TEXT = 'Incorrect username or password.';

export class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly errorMessage: Locator;
  readonly createAccountButton: Locator;
  readonly forgotPasswordButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page.locator('#login-username');
    this.passwordInput = page.locator('#login-password');
    // Two "Sign in" buttons exist on the form (a tab and the submit);
    // the submit is the last one — verified live 2026-12-07.
    this.signInButton = page.getByRole('button', { name: 'Sign in', exact: true }).last();
    this.errorMessage = page.getByText(LOGIN_ERROR_TEXT, { exact: true });
    this.createAccountButton = page.getByRole('button', { name: 'Create account', exact: true }).first();
    this.forgotPasswordButton = page.getByRole('button', { name: 'Forgot password?', exact: true }).first();
  }

  async expectFormVisible(): Promise<void> {
    await expect(this.usernameInput).toBeVisible();
    await expect(this.passwordInput).toBeVisible();
    await expect(this.signInButton).toBeVisible();
  }

  async signIn(username: string, password: string): Promise<void> {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }

  async expectLoginRejected(): Promise<void> {
    await expect(this.errorMessage).toBeVisible();
    await expect(this.page).toHaveURL(/\/auth\/login$/);
    await expect(this.usernameInput).toBeVisible();
  }
}
