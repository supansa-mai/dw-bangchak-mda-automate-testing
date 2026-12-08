import type { Locator, Page } from '@playwright/test';

/** Shown instead of a page when there is no valid session (never signed in, signed out, or timed out) */
export class SessionExpiredComponent {
  readonly title: Locator;
  readonly backToSignInButton: Locator;

  constructor(page: Page) {
    // A heading on UAT (/session-expired); the page's route announcer repeats the text in an alert, so not getByText
    this.title = page.getByRole('heading', { name: 'Session Expired', level: 1 });
    this.backToSignInButton = page
      .getByRole('button', { name: 'Back to Sign in' })
      .or(page.getByRole('link', { name: 'Back to Sign in' }));
  }
}
