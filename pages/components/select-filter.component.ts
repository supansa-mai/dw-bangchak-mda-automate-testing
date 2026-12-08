import type { Locator, Page } from '@playwright/test';

/**
 * A list-page filter: a button (aria-label = `label`) that shows the picked option ("All Roles", "Approved") and opens
 * a listbox with the same name; one option at a time, and the list loads as soon as one is picked.
 */
export class SelectFilter {
  readonly trigger: Locator;
  readonly list: Locator;
  /** Only filters that start empty ("Select Activity") get one once an option is picked; "All …" filters reset by option */
  readonly clearButton: Locator;

  constructor(
    private readonly page: Page,
    label: string,
  ) {
    this.trigger = page.getByRole('button', { name: label, exact: true });
    this.list = page.getByRole('listbox', { name: label, exact: true });
    this.clearButton = page.getByRole('button', { name: `Clear ${label}`, exact: true });
  }

  option(name: string) {
    return this.list.getByRole('option', { name, exact: true });
  }

  /** The options to pick from, without the "All …" option that resets the filter */
  get options() {
    return this.list.getByRole('option').filter({ hasNotText: /^All / });
  }

  async open() {
    await this.trigger.click();
  }

  /**
   * Back to no choice: "All …" filters (User Management) have no clear (x) button, so their "All …" option is picked;
   * the others ("Select Activity") use their clear button
   */
  async reset() {
    if (await this.clearButton.isVisible()) return this.clearButton.click();
    await this.open();
    await this.list.getByRole('option', { name: /^All / }).click();
  }

  /** Picking an option replaces the one picked before */
  async select(name: string) {
    await this.open();
    await this.option(name).click();
  }
}
