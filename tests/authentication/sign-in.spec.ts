import { test, expect } from '@fixtures';
import { SessionExpiredComponent } from '@pages/components/session-expired.component';

test.use({ role: null });

test.describe('TS01-TC01 ผู้ใช้งานสามารถเห็นหน้า Sign in', () => {
  test('แสดงหน้า Sign in ที่มีแค่ปุ่ม Sign in with Microsoft', { tag: '@smoke' }, async ({ page, signInPage }) => {
    await signInPage.goto();

    await expect(signInPage.logo).toBeVisible();
    await expect(signInPage.title).toBeVisible();
    await expect(signInPage.signInWithMicrosoftButton).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
  });

  test('เปิดหน้าอื่นโดยตรงโดยไม่มี session แสดง Session Expired และกลับหน้า Sign in ได้', async ({
    page,
    signInPage,
  }) => {
    const expired = new SessionExpiredComponent(page);

    await page.goto('/dashboard/users');

    await expect(expired.title).toBeVisible();
    await expect(page.getByRole('table')).toBeHidden();
    await expired.backToSignInButton.click();
    await expect(signInPage.signInWithMicrosoftButton).toBeVisible();
  });
});

test.describe('TS01-TC02 การเข้าสู่ระบบสำเร็จ - ผู้ใช้งานมี Role, Company และสถานะ Approved + Active', () => {
  // Signing in all the way, with its Login log, is in login-logout.spec.ts
  test('กด Sign in with Microsoft แล้วไปหน้า Sign in ของ Microsoft', async ({ page, signInPage }) => {
    await signInPage.goto();

    await signInPage.startMicrosoftSignIn();

    await expect(page).toHaveURL(/login\.microsoftonline\.com/);
  });

  test.describe('มี session ที่ยังไม่หมดอายุ', () => {
    test.use({ role: 'end-user' });

    test('เปิดระบบแล้วไปหน้า Home ตาม Role ทันที', async ({ page, signInPage }) => {
      await signInPage.goto();

      // The Workspace page has no heading yet (placeholder), so check where the app landed
      await expect(page).toHaveURL(/\/dashboard\/workspace/);
      await expect(signInPage.signInWithMicrosoftButton).toBeHidden();
    });
  });
});
