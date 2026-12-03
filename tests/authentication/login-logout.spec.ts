import type { Locator, Page } from '@playwright/test';
import { test, expect } from '@fixtures';
import { credentialsFor, manualLogin } from '@config/auth';
import { scaled } from '@config/environments';
import { expectLogged, expectNewLog } from '@helpers/activity-log';
import type { ActivityLogPage, LogQuery } from '@pages/activity-log.page';
import { SessionExpiredComponent } from '@pages/components/session-expired.component';
import { SidebarComponent } from '@pages/components/sidebar.component';
import { SignInPage } from '@pages/sign-in.page';

test.fixme(true, 'Draft: locators not verified on the real page (user menu, Logout, log Description)');

// These tests sign in through Microsoft themselves, which needs an account without MFA
// eslint-disable-next-line playwright/no-skipped-test -- only when signing in by hand (MFA)
test.skip(manualLogin, 'Signs in by itself: needs MANUAL_LOGIN=0 and an account without MFA');

// Every test signs the End user in and out and counts its Login/Logout logs, so they must not overlap.
// Each sign-in is a new session; the saved End user session other specs use stays valid.
// Microsoft sign-in plus waiting for logs takes longer than the default timeout
test.describe.configure({ mode: 'default', timeout: scaled(120_000) });

const USER = 'end-user';
const HOME = 'Workspace';

/** A new window signed in as the End user through Microsoft, already on its home page */
async function signIn(openSignedOut: () => Promise<Page>) {
  const page = await openSignedOut();
  await new SignInPage(page).signInWithMicrosoft(USER);
  await expect(page.getByRole('heading', { name: HOME, level: 1 })).toBeVisible({ timeout: scaled(30_000) });
  return page;
}

const userLogs = (activity: 'Login' | 'Logout') =>
  ({ email: credentialsFor(USER).email, activity }) satisfies LogQuery;

/** The session token in a Login/Logout log's Description */
async function sessionToken(logs: ActivityLogPage, log: Locator) {
  // Verify on the real page: the token is shown in full, not cut short
  const token = (await logs.cell(log, 'Description').innerText()).match(/session token (\S+)/)?.[1];
  expect(token, 'session token in the Description').toBeTruthy();
  return token!;
}

// The test's own page is the System Admin who reads the logs
test.describe('TS01-TC02 การเข้าสู่ระบบสำเร็จ - ผู้ใช้งานมี Role, Company และสถานะ Approved + Active', () => {
  test(
    'Sign in ด้วย Microsoft แล้วไปหน้า Home ตาม Role และบันทึก Login log',
    { tag: '@smoke' },
    async ({ openSignedOut, activityLogPage: logs }) => {
      const before = await logs.count(userLogs('Login'));

      await signIn(openSignedOut);

      const log = await expectNewLog(logs, userLogs('Login'), before, /logged in at .+ with session token/);
      await expect(logs.cell(log, 'Activity')).toHaveText('Login');
      await expect(logs.cell(log, 'Object')).toHaveText(/^-?$/);
    },
  );
});

test.describe('TS03-TC01 ผู้ใช้งานสามารถออกจากระบบ', () => {
  test('Logout แล้วกลับหน้า Sign in และ Logout log มี session token เดียวกับ Login log', async ({
    openSignedOut,
    activityLogPage: logs,
  }) => {
    const page = await signIn(openSignedOut);
    const before = await logs.count(userLogs('Logout'));

    await new SidebarComponent(page).logout();

    await expect(new SignInPage(page).signInWithMicrosoftButton).toBeVisible();

    await test.step('Logout log มีระยะเวลา session และ token ตรงกับ Login log ของ session นี้', async () => {
      const log = await expectNewLog(logs, userLogs('Logout'), before, /logged out at .+ \(session duration/);
      await expect(logs.cell(log, 'Object')).toHaveText(/^-?$/);
      await expectLogged(logs, userLogs('Login'), await sessionToken(logs, log));
    });
  });

  test('Logout แล้วกด Back ของ browser แสดง Session Expired ไม่เห็นหน้าเดิม และกลับหน้า Sign in ได้', async ({
    openSignedOut,
  }) => {
    const page = await signIn(openSignedOut);
    const expired = new SessionExpiredComponent(page);
    await new SidebarComponent(page).logout();
    await expect(new SignInPage(page).signInWithMicrosoftButton).toBeVisible();

    await page.goBack();

    await expect(expired.title).toBeVisible();
    await expect(page.getByRole('heading', { name: HOME, level: 1 })).toBeHidden();
    await expired.backToSignInButton.click();
    await expect(new SignInPage(page).signInWithMicrosoftButton).toBeVisible();
  });

  test('Logout ที่ browser A แล้ว browser B ยังใช้งานได้', async ({ openSignedOut }) => {
    const browserA = await signIn(openSignedOut);
    const browserB = await signIn(openSignedOut);

    await new SidebarComponent(browserA).logout();
    await expect(new SignInPage(browserA).signInWithMicrosoftButton).toBeVisible();

    await browserB.reload();
    await expect(browserB.getByRole('heading', { name: HOME, level: 1 })).toBeVisible();
    await new SidebarComponent(browserB).open('Report&Section');
    await expect(new SignInPage(browserB).signInWithMicrosoftButton).toBeHidden();
  });
});
