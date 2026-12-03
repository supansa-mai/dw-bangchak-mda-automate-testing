import { expect, type Locator } from '@playwright/test';
import type { PaginationComponent } from '@pages/components/pagination.component';

/**
 * The paging rows every list tab has: 20 rows per page by default, next / previous / last / first, then 50 per page.
 * Needs more than 20 rows in the list; whatever search or filter is on must stay on (the caller checks it after)
 */
export async function expectPaging(pagination: PaginationComponent, rows: Locator) {
  await expect(pagination.range).toHaveText(/^1-20 of \d+$/);
  const total = await pagination.total();
  expect(total, 'the list needs more than 20 rows').toBeGreaterThan(20);
  await expect(rows).toHaveCount(20);

  await pagination.nextPage.click();
  await expect(pagination.range).toHaveText(`21-${Math.min(40, total)} of ${total}`);
  await pagination.previousPage.click();
  await expect(pagination.range).toHaveText(`1-20 of ${total}`);
  await pagination.lastPage.click();
  await expect(pagination.range).toHaveText(new RegExp(`^\\d+-${total} of ${total}$`));
  await pagination.firstPage.click();
  await expect(pagination.range).toHaveText(`1-20 of ${total}`);

  await pagination.setRowsPerPage(50);
  await expect(pagination.range).toHaveText(`1-${Math.min(50, total)} of ${total}`);
  await expect(rows).toHaveCount(Math.min(50, total));
}

/** Searching from page 2 shows page 1 of the results, with the page count worked out again */
export async function expectSearchFromPage2(pagination: PaginationComponent, search: () => Promise<void>) {
  await pagination.nextPage.click();
  await expect(pagination.range).toHaveText(/^21-/);
  const totalBefore = await pagination.total();

  await search();

  await expect(pagination.range).toHaveText(/^1-\d+ of \d+$/);
  await expect.poll(() => pagination.total()).not.toBe(totalBefore);
}
