import type { Locator, Page } from '@playwright/test';

/** Rows per page + "1-20 of 57" + first/previous/next/last, under the tables (the app names them in Thai) */
export class PaginationComponent {
  readonly rowsPerPage: Locator;
  readonly range: Locator;
  readonly firstPage: Locator;
  readonly previousPage: Locator;
  readonly nextPage: Locator;
  readonly lastPage: Locator;

  constructor(private readonly page: Page) {
    this.rowsPerPage = page.getByRole('button', { name: 'จำนวนแถวต่อหน้า' });
    this.range = page.getByText(/^\d+-\d+ of \d+$/);
    this.firstPage = page.getByRole('button', { name: 'หน้าแรก' });
    this.previousPage = page.getByRole('button', { name: 'หน้าก่อนหน้า' });
    this.nextPage = page.getByRole('button', { name: 'หน้าถัดไป' });
    this.lastPage = page.getByRole('button', { name: 'หน้าสุดท้าย' });
  }

  async setRowsPerPage(rows: number) {
    await this.rowsPerPage.click();
    await this.page
      .getByRole('listbox', { name: 'จำนวนแถวต่อหน้า' })
      .getByRole('option', { name: String(rows), exact: true })
      .click();
  }

  /** Total count from "1-20 of 57" */
  async total() {
    return Number((await this.range.textContent())?.match(/of (\d+)/)?.[1]);
  }
}
