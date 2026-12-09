import type { Locator, Page } from '@playwright/test';
import { scaled } from '@config/environments';

/**
 * Opens `path` and waits for `ready` (something the page only shows once it has loaded). Under load UAT can stay on
 * "Loading…", so the page is reloaded once if `ready` hasn't shown up after a while.
 */
export async function openPage(page: Page, path: string, ready: Locator) {
  await page.goto(path);
  try {
    await ready.waitFor({ timeout: scaled(20_000) });
  } catch {
    await page.reload();
    await ready.waitFor({ timeout: scaled(30_000) });
  }
}
