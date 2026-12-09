import { test as base, type BrowserContext, type Page } from '@playwright/test';
import { ActivityLogPage } from '@pages/activity-log.page';
import { CompanyManagementPage } from '@pages/company-management.page';
import { ReportSectionPage } from '@pages/report-section.page';
import { SignInPage } from '@pages/sign-in.page';
import { UserManagementPage } from '@pages/user-management.page';
import { authFile, hasAccount, type Role } from '@config/auth';

type Options = {
  /** Role whose saved session the test runs with; `null` = no session (signed out). */
  role: Role | null;
};

type Fixtures = {
  signInPage: SignInPage;
  companyManagementPage: CompanyManagementPage;
  userManagementPage: UserManagementPage;
  activityLogPage: ActivityLogPage;
  reportSectionPage: ReportSectionPage;
  /**
   * Names of section templates the test adds; a System Admin deletes the ones still there after the test, so
   * templates don't pile up (they are soft deleted)
   */
  sectionsToDelete: string[];
  /** The same for report templates; they are deleted before the sections they use */
  reportsToDelete: string[];
  /** A second browser window signed in as another role, e.g. the Super user who approves; closed after the test */
  openAs: (role: Role) => Promise<Page>;
  /** A second browser window with no session, for tests that sign in and out themselves; closed after the test */
  openSignedOut: () => Promise<Page>;
  /** Opens a window in a new context (with this session, or none); used by openAs and openSignedOut */
  newWindow: (storageState?: string) => Promise<Page>;
};

export const test = base.extend<Options & Fixtures>({
  role: ['system-admin', { option: true }],
  storageState: async ({ role }, use, testInfo) => {
    if (role) testInfo.skip(!hasAccount(role), `No ${role} account in .env`);
    await use(role ? authFile(role) : { cookies: [], origins: [] });
  },
  signInPage: async ({ page }, use) => {
    await use(new SignInPage(page));
  },
  companyManagementPage: async ({ page }, use) => {
    await use(new CompanyManagementPage(page));
  },
  userManagementPage: async ({ page }, use) => {
    await use(new UserManagementPage(page));
  },
  activityLogPage: async ({ page }, use) => {
    await use(new ActivityLogPage(page));
  },
  reportSectionPage: async ({ page }, use) => {
    await use(new ReportSectionPage(page));
  },
  // Depends on sectionsToDelete only so it tears down first: a section in use is deleted after its report template
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  reportsToDelete: async ({ newWindow, sectionsToDelete }, use) => {
    const names: string[] = [];
    await use(names);
    if (names.length === 0) return;
    const admin = new ReportSectionPage(await newWindow(authFile('system-admin')));
    for (const name of names) await admin.deleteReportIfPresent(name);
  },
  sectionsToDelete: async ({ newWindow }, use) => {
    const names: string[] = [];
    await use(names);
    if (names.length === 0) return;
    const admin = new ReportSectionPage(await newWindow(authFile('system-admin')));
    for (const name of names) await admin.deleteSectionIfPresent(name);
  },
  openAs: async ({ newWindow }, use, testInfo) => {
    await use(async (role) => {
      testInfo.skip(!hasAccount(role), `No ${role} account in .env`);
      return newWindow(authFile(role));
    });
  },
  openSignedOut: async ({ newWindow }, use) => {
    await use(() => newWindow());
  },
  newWindow: async ({ browser, baseURL, locale, timezoneId }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (storageState) => {
      // browser.newContext() doesn't get the project's `use` options, so pass the ones the app depends on
      const context = await browser.newContext({ storageState, baseURL, locale, timezoneId });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});

export { expect } from '@playwright/test';

/** A case from the sheet that can't be written yet; the title says what it waits for. Shows as fixme in the report */
export function todo(title: string) {
  test.fixme(title, async () => {});
}
