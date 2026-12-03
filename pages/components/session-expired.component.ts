import type { Locator, Page } from '@playwright/test';

/** Shown instead of a page when there is no valid session (never signed in, signed out, or timed out) */
export class SessionExpiredComponent {
  readonly title: Locator;
  readonly backToSignInButton: Locator;

  constructor(page: Page) {
    // Verify on the real page: whether the title is a heading and Back to Sign in a button or a link
    this.title = page.getByText('Session Expired', { exact: true });
    this.backToSignInButton = page
      .getByRole('button', { name: 'Back to Sign in' })
      .or(page.getByRole('link', { name: 'Back to Sign in' }));
  }
}
