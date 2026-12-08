import { expect, type Page } from '@playwright/test';
import { credentialsFor, manualLogin, type Role } from '@config/auth';
import { scaled } from '@config/environments';

export const MANUAL_LOGIN_TIMEOUT = 5 * 60_000;

export class MicrosoftLoginPage {
  constructor(private readonly page: Page) {}

  async signInAs(role: Role) {
    await expect(this.page).toHaveURL(/login\.microsoftonline\.com/);
    if (manualLogin) {
      // MFA can't be automated: the tester finishes sign-in in the headed browser.
      console.log(`>> Sign in as ${role} in the browser window (${MANUAL_LOGIN_TIMEOUT / 60_000} min limit)`);
      return;
    }
    const { email, password } = credentialsFor(role);
    // Microsoft follows the browser locale (th-TH in playwright.config.ts), so match both languages
    await this.page.locator('input[name="loginfmt"]').fill(email);
    await this.page.getByRole('button', { name: /^(Next|ถัดไป)$/ }).click();
    // The password step slides in: typing before it settles can leave the field empty
    await this.page.getByRole('heading', { name: /^(Enter password|ใส่รหัสผ่าน)$/ }).waitFor();
    const passwordInput = this.page.locator('input[name="passwd"]');
    await passwordInput.fill(password);
    await expect(passwordInput).toHaveValue(password);
    await this.page.getByRole('button', { name: /^(Sign in|ลงชื่อเข้าใช้)$/ }).click();

    const staySignedIn = this.page.getByRole('button', { name: /^(Yes|ใช่)$/ });
    const keepAccountSecure = this.page.getByRole('heading', {
      name: /keep your account secure|ปกป้องบัญชีของคุณให้ปลอดภัย/i,
    });
    await expect(staySignedIn.or(keepAccountSecure)).toBeVisible();
    if (await keepAccountSecure.isVisible()) await this.skipSecuritySetup();
    await staySignedIn.click();
  }

  /**
   * Azure asks some UAT accounts to register MFA ("Let's keep your account secure") but still lets them skip it.
   * Microsoft allows only a limited number of skips; once it stops offering [Skip setup], ask BCP IT to exempt the account.
   */
  private async skipSecuritySetup() {
    await this.page.getByRole('button', { name: /^(Next|ถัดไป)$/ }).click();
    // The setup page (mysignins.microsoft.com/register) can take longer to load than the default action timeout
    await this.page
      .getByRole('button', { name: /^(Skip setup|ข้ามการตั้งค่า)$/ })
      .click({ timeout: scaled(45_000) });
  }
}
