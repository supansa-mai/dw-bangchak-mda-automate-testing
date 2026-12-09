import { expect, test, type Locator } from '@playwright/test';
import { scaled } from '@config/environments';
import type { ActivityLogPage, LogQuery } from '@pages/activity-log.page';

/** A log can land a while after the action, so each check reloads the list until it shows up */
const LOG_TIMEOUT = 60_000;

/**
 * Waits until `query` matches at least `added` more logs than `before` (from `logs.count(query)` taken before the
 * action), then returns the newest row (logs are listed newest first). Only checks that the log is there, not its
 * Description: other tests by the same account may add logs too, so this is "at least", not "exactly".
 */
export async function expectNewLog(
  logs: ActivityLogPage,
  query: LogQuery,
  before: number,
  added = 1,
): Promise<Locator> {
  // The wait is on top of the test's own steps, so it must not eat into the test timeout
  test.info().setTimeout(test.info().timeout + scaled(LOG_TIMEOUT));
  await expect
    .poll(() => logs.count(query), { timeout: scaled(LOG_TIMEOUT), intervals: [2_000, 5_000] })
    .toBeGreaterThanOrEqual(before + added);
  return logs.rows.first();
}

