import { expect, type Locator } from '@playwright/test';
import type { PaginationComponent } from '@pages/components/pagination.component';

/** "first-last of total" with `first` as given and `last` the end of a page of `size` (or the total) */
async function expectRange(pagination: PaginationComponent, first: number | 'last', size: number) {
  await expect
    .poll(async () => {
      const [from, to, total] = (
        (await pagination.range.textContent())?.match(/^(\d+)-(\d+) of (\d+)$/) ?? []
      )
        .slice(1)
        .map(Number);
      if (first === 'last') return to === total && from === to - ((total - 1) % size);
      return from === first && to === Math.min(first + size - 1, total);
    })
    .toBe(true);
}

/**
 * The paging rows every list tab has: 20 rows per page by default, next / previous / last / first, then 50 per page.
 * Needs more than 20 rows in the list; whatever search or filter is on must stay on (the caller checks it after).
 * The total may grow while the test runs (other tests write Activity Logs), so each page is checked against the
 * total it shows.
 */
export async function expectPaging(pagination: PaginationComponent, rows: Locator) {
  await expect(pagination.range).toHaveText(/^1-20 of \d+$/);
  expect(await pagination.total(), 'the list needs more than 20 rows').toBeGreaterThan(20);
  await expect(rows).toHaveCount(20);

  await pagination.nextPage.click();
  await expectRange(pagination, 21, 20);
  await pagination.previousPage.click();
  await expectRange(pagination, 1, 20);
  await pagination.lastPage.click();
  await expectRange(pagination, 'last', 20);
  await pagination.firstPage.click();
  await expectRange(pagination, 1, 20);

  await pagination.setRowsPerPage(50);
  await expectRange(pagination, 1, 50);
  await expect(rows).toHaveCount(Math.min(50, await pagination.total()));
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
