import type { Page } from '@playwright/test';
import { test, expect } from '@fixtures';
import { HOME_URL, credentialsFor, manualLogin } from '@config/auth';
import { scaled } from '@config/environments';
import { expectNewLog } from '@helpers/activity-log';
import type { LogQuery } from '@pages/activity-log.page';
import { SidebarComponent } from '@pages/components/sidebar.component';
import { SignInPage } from '@pages/sign-in.page';

// These tests sign in through Microsoft themselves, which needs an account without MFA
// eslint-disable-next-line playwright/no-skipped-test -- only when signing in by hand (MFA)
test.skip(manualLogin, 'Signs in by itself: needs MANUAL_LOGIN=0 and an account without MFA');

// Every test signs the End user in and out and counts its Login/Logout logs, so they must not overlap.
// Each sign-in is a new session; the saved End user session other specs use stays valid.
// Microsoft sign-in plus waiting for logs takes longer than the default timeout
test.describe.configure({ mode: 'default', timeout: scaled(120_000) });

const USER = 'end-user';
const HOME = HOME_URL[USER];

/** A new window signed in as the End user through Microsoft, already on its home page */
async function signIn(openSignedOut: () => Promise<Page>) {
  const page = await openSignedOut();
  await new SignInPage(page).signInWithMicrosoft(USER);
  await expect(page).toHaveURL(HOME, { timeout: scaled(30_000) });
  return page;
}

const userLogs = (activity: 'Login' | 'Logout') =>
  ({ email: credentialsFor(USER).email, activity }) satisfies LogQuery;

// The test's own page is the System Admin who reads the logs
test.describe('TS01-TC02 การเข้าสู่ระบบสำเร็จ - ผู้ใช้งานมี Role, Company และสถานะ Approved + Active', () => {
  test(
    'Sign in ด้วย Microsoft แล้วไปหน้า Home ตาม Role และบันทึก Login log',
    { tag: '@smoke' },
    async ({ openSignedOut, activityLogPage: logs }) => {
      const before = await logs.count(userLogs('Login'));

      await signIn(openSignedOut);

      await expectNewLog(logs, userLogs('Login'), before);
    },
  );
});

test.describe('TS03-TC01 ผู้ใช้งานสามารถออกจากระบบ', () => {
  test('Logout แล้วกลับหน้า Sign in และบันทึก Logout log', async ({
    openSignedOut,
    activityLogPage: logs,
  }) => {
    const page = await signIn(openSignedOut);
    const before = await logs.count(userLogs('Logout'));

    await new SidebarComponent(page).logout();

    await expect(new SignInPage(page).signInWithMicrosoftButton).toBeVisible();

    await test.step('บันทึก Logout log', async () => {
      await expectNewLog(logs, userLogs('Logout'), before);
    });
  });

  // The sheet has a Session Expired page; on UAT, Back after Logout lands on Microsoft's sign-in callback (an
  // AADSTS900561 error page) because Logout replaced the app page in the history. Either way the app shows nothing.
  test('Logout แล้วกด Back ของ browser ไม่เห็นหน้าเดิม และเปิดระบบใหม่ต้อง Sign in', async ({ openSignedOut }) => {
    const page = await signIn(openSignedOut);
    const signInPage = new SignInPage(page);
    await new SidebarComponent(page).logout();
    await expect(signInPage.signInWithMicrosoftButton).toBeVisible();

    await page.goBack();

    await expect(page).not.toHaveURL(HOME);
    await expect(new SidebarComponent(page).logoutButton).toBeHidden();
    await signInPage.goto();
    await expect(signInPage.signInWithMicrosoftButton).toBeVisible();
  });

  test('Logout ที่ browser A แล้ว browser B ยังใช้งานได้', async ({ openSignedOut }) => {
    const browserA = await signIn(openSignedOut);
    const browserB = await signIn(openSignedOut);

    await new SidebarComponent(browserA).logout();
    await expect(new SignInPage(browserA).signInWithMicrosoftButton).toBeVisible();

    await browserB.reload();
    await expect(browserB).toHaveURL(HOME);
    await new SidebarComponent(browserB).open('Report&Section');
    await expect(new SignInPage(browserB).signInWithMicrosoftButton).toBeHidden();
  });
});
