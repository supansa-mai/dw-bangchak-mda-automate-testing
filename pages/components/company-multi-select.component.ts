import type { Locator, Page } from '@playwright/test';

/**
 * A "Company" button that shows the picked companies ("BCP, BCPG", or "Select Company") and opens a listbox where
 * several can be ticked, with a "Search Company" box; used by the list filters and the template forms.
 * Verify on the real page: the listbox, search box and clear button names (taken from the Edit User dialog)
 */
export class CompanyMultiSelect {
  readonly trigger: Locator;
  readonly list: Locator;
  readonly searchInput: Locator;
  readonly clearButton: Locator;

  constructor(
    private readonly page: Page,
    scope: Page | Locator = page,
  ) {
    this.trigger = scope.getByRole('button', { name: 'Company', exact: true });
    this.list = page.getByRole('listbox', { name: 'Company', exact: true });
    this.searchInput = page.getByRole('textbox', { name: 'Search Company' });
    this.clearButton = scope.getByRole('button', { name: 'Clear Company', exact: true });
  }

  option(name: string) {
    return this.list.getByRole('option', { name, exact: true });
  }

  get options() {
    return this.list.getByRole('option');
  }

  async open() {
    if (!(await this.list.isVisible())) await this.trigger.click();
  }

  async close() {
    await this.page.keyboard.press('Escape');
    await this.list.waitFor({ state: 'hidden' });
  }

  async search(keyword: string) {
    await this.open();
    await this.searchInput.fill(keyword);
  }

  /** Ticks `names` on top of what is already picked */
  async select(names: string[]) {
    await this.open();
    for (const name of names) await this.option(name).click();
    await this.close();
  }

  /** Unticks `names`, leaving the rest picked */
  async deselect(names: string[]) {
    await this.select(names);
  }
}
