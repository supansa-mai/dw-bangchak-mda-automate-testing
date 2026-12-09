import type { Locator, Page } from '@playwright/test';

/** A confirm popup found by its title, with Cancel and a confirm button ("Approve", "Add", "Save", "Delete") */
export class ConfirmDialog {
  readonly root: Locator;
  readonly confirmButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page, title: string | RegExp, confirmLabel: string | RegExp) {
    this.root = page.getByRole('dialog', { name: title });
    this.confirmButton = this.root.getByRole('button', { name: confirmLabel });
    this.cancelButton = this.root.getByRole('button', { name: 'Cancel', exact: true });
  }
}
