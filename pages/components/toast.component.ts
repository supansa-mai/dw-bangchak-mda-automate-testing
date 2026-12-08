import type { Locator, Page } from '@playwright/test';

/** The generic toast for any failed API call, the same on every page */
export const TOAST_API_ERROR = { title: 'Something went wrong', message: 'Please try again.' } as const;

export class ToastComponent {
  private readonly root: Locator;

  constructor(page: Page) {
    // react-toastify on UAT: its Toastify__toast class is the library's stable hook (role=alert is shared with the
    // route announcer)
    this.root = page.locator('.Toastify__toast');
  }

  withTitle(title: string) {
    return this.root.filter({ hasText: title });
  }
}
