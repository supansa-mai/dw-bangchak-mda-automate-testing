import { test as setup, expect } from '@playwright/test';
import { MANUAL_LOGIN_TIMEOUT } from '@pages/microsoft-login.page';
import { SignInPage } from '@pages/sign-in.page';
import { ROLES, authFile, hasAccount, manualLogin } from '@config/auth';
import { baseURL, scaled } from '@config/environments';

const appOrigin = new URL(baseURL).origin;
const signedInTimeout = manualLogin ? MANUAL_LOGIN_TIMEOUT : scaled(30_000);

for (const role of ROLES) {
  setup(`sign in as ${role}`, async ({ page }) => {
    // The role's tests are skipped too (fixtures/index.ts), so the rest still run
    // eslint-disable-next-line playwright/no-skipped-test -- only a role with no account in .env
    setup.skip(!hasAccount(role), `No ${role} account in .env`);
    setup.setTimeout(signedInTimeout + scaled(30_000));

    await new SignInPage(page).signInWithMicrosoft(role);

    await expect(page).toHaveURL((url) => url.origin === appOrigin && !/sign-?in|login/i.test(url.pathname), {
      timeout: signedInTimeout,
    });
    await page.context().storageState({ path: authFile(role) });
  });
}
