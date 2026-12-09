import { test, expect } from '@fixtures';
import { credentialsFor } from '@config/auth';
import { expectNewLog } from '@helpers/activity-log';
import { uniqueName } from '@helpers/test-data';
import type { ActivityLogPage, LogQuery } from '@pages/activity-log.page';
import { TOAST_COMPANY_ADDED, TOAST_COMPANY_EDITED } from '@pages/company-management.page';

// Seed company for the cases that must not save anything, so they create no data
const UNCHANGED_COMPANY = 'BBGI';

/** Saving a duplicate name renames a real company if the app lets it through: check it once by hand first */
const UNSAFE_DUPLICATE_SUBMIT = 'Submits a duplicate name on UAT: check by hand that the app blocks it first';

const adminLogs = (activity: 'Create' | 'View' | 'Edit') =>
  ({ email: credentialsFor('system-admin').email, activity, object: 'Company' }) satisfies LogQuery;

/** Opening the modal wrote a View log, and nothing wrote an Edit log */
async function expectViewedNotEdited(logs: ActivityLogPage, before: { views: number; edits: number }) {
  await expectNewLog(logs, adminLogs('View'), before.views);
  // The View log is there, so an Edit log would be too by now
  await expect.poll(() => logs.count(adminLogs('Edit'))).toBe(before.edits);
}

/** Log counts to compare with after the action */
async function countViewsAndEdits(logs: ActivityLogPage) {
  return { views: await logs.count(adminLogs('View')), edits: await logs.count(adminLogs('Edit')) };
}

test.describe('TS03-TC01 System Admin สามารถแก้ไขชื่อบริษัท', () => {
  test('แก้ชื่อซ้ำกับบริษัทอื่น แสดง error ไม่บันทึก และมีแค่ View log', async ({
    companyManagementPage: companies,
    activityLogPage: logs,
  }) => {
    test.fixme(true, UNSAFE_DUPLICATE_SUBMIT);
    const dialog = companies.editDialog;
    const before = await countViewsAndEdits(logs);
    await companies.goto();
    await companies.openEditDialog(UNCHANGED_COMPANY);
    await dialog.fill({ name: 'BCPG' });

    await dialog.submit();

    await expect(dialog.duplicateNameError).toBeVisible();
    await expect(dialog.submitButton).toBeDisabled();
    await dialog.cancelButton.click();
    await expect(companies.row(UNCHANGED_COMPANY)).toBeVisible();
    await expectViewedNotEdited(logs, before);
  });

  test('ลบชื่อออกทั้งหมด ปุ่ม Save กดไม่ได้', async ({ companyManagementPage: companies }) => {
    await companies.goto();
    await companies.openEditDialog(UNCHANGED_COMPANY);

    await companies.editDialog.companyNameInput.clear();

    await expect(companies.editDialog.submitButton).toBeDisabled();
  });

  test('ไม่แก้ค่า ปุ่ม Save กดไม่ได้ และบันทึก View log ตอนเปิด modal', async ({
    companyManagementPage: companies,
    activityLogPage: logs,
  }) => {
    const before = await countViewsAndEdits(logs);
    await companies.goto();

    await companies.openEditDialog(UNCHANGED_COMPANY);

    await expect(companies.editDialog.companyNameInput).toHaveValue(UNCHANGED_COMPANY);
    await expect(companies.editDialog.submitButton).toBeDisabled();
    await companies.editDialog.cancelButton.click();
    await expectViewedNotEdited(logs, before);
  });

  test('แก้ค่าแล้วกด Cancel ข้อมูลเดิมไม่เปลี่ยน และไม่มี Edit log', async ({
    companyManagementPage: companies,
    activityLogPage: logs,
  }) => {
    const before = await countViewsAndEdits(logs);
    await companies.goto();
    await companies.openEditDialog(UNCHANGED_COMPANY);
    await companies.editDialog.fill({ name: uniqueName() });

    await companies.editDialog.cancelButton.click();

    await expect(companies.editDialog.root).toBeHidden();
    await expect(companies.row(UNCHANGED_COMPANY)).toBeVisible();
    await expectViewedNotEdited(logs, before);
  });
});

test.describe('TS03-TC02 System Admin สามารถแก้ไข Main Company', () => {
  // Companies can't be deleted, so one parent and one child go through every add (TS02-TC01) and edit case:
  // 2 new companies per run. The parent's name also covers Thai and special characters (TS02-TC03)
  test(
    'เพิ่มบริษัทแล้วแก้ชื่อและ Main Company ทุกแบบสำเร็จ',
    { tag: ['@smoke', '@creates-data'] },
    async ({ page, companyManagementPage: companies, userManagementPage: users, activityLogPage: logs }) => {
      test.slow(); // adds 2 companies, edits them 5 times and checks 3 kinds of logs
      const dialog = companies.editDialog;
      const name = `${uniqueName()} บางจาก & Co. <test>`;
      const renamed = `${name} Edited`;
      const finalName = `${name} Final`;
      const child = uniqueName('Child');
      const createsBefore = await logs.count(adminLogs('Create'));
      const before = await countViewsAndEdits(logs);

      await test.step('TS02-TC01 เพิ่มบริษัทโดยไม่เลือก Main Company', async () => {
        await companies.goto();
        await companies.addCompany({ name });
        await expect(companies.toast.withTitle(TOAST_COMPANY_ADDED)).toContainText(
          'You can now assign users and datasources to this company.',
        );
        await companies.search(name);
        await expect(companies.row(name)).toBeVisible();
        await expect(companies.mainCompanyOf(name)).toHaveText('-');
      });

      await test.step('TS02-TC01 บริษัทใหม่แสดงใน Company dropdown ของ Edit User Detail', async () => {
        // Any approved user will do: the dialog is closed with Cancel, so nothing is saved
        const { email } = credentialsFor('end-user');
        await users.goto();
        await users.openEditDialog(email);
        await users.editDialog.searchCompany(name);
        await expect(users.editDialog.companyOption(name)).toBeVisible();
        await page.keyboard.press('Escape');
        await users.editDialog.cancelButton.click();
      });

      await test.step('TS02-TC01 เพิ่มบริษัทพร้อมเลือก Main Company', async () => {
        await companies.goto();
        await companies.addCompany({ name: child, mainCompany: name });
        await companies.search(child);
        await expect(companies.mainCompanyOf(child)).toHaveText(name);
      });

      await test.step('Dropdown Main Company ไม่แสดงบริษัทตัวเองและบริษัทลูก', async () => {
        await companies.search(name);
        await companies.openEditDialog(name);
        await dialog.openMainCompanyList();
        await expect(dialog.mainCompanyOption('BCP')).toBeVisible();
        await expect(dialog.mainCompanyOption(name)).toBeHidden();
        await expect(dialog.mainCompanyOption(child)).toBeHidden();
        await page.keyboard.press('Escape');
        await dialog.cancelButton.click();
      });

      await test.step('เพิ่ม Main Company ให้บริษัทที่ยังไม่มี', async () => {
        await companies.editCompany(name, { mainCompany: 'BBGI' });
        await expect(companies.toast.withTitle(TOAST_COMPANY_EDITED)).toBeVisible();
        await expect(companies.mainCompanyOf(name)).toHaveText('BBGI');
      });

      await test.step('เปลี่ยน Main Company เป็นบริษัทอื่น', async () => {
        await companies.editCompany(name, { mainCompany: 'BCPG' });
        await expect(companies.mainCompanyOf(name)).toHaveText('BCPG');
      });

      await test.step('ลบ Main Company ออก ตารางแสดง "-"', async () => {
        await companies.openEditDialog(name);
        await dialog.mainCompanyClearButton.click();
        await dialog.submit();
        await expect(dialog.root).toBeHidden();
        await expect(companies.mainCompanyOf(name)).toHaveText('-');
      });

      await test.step('TS03-TC01 แก้ชื่อบริษัท', async () => {
        await companies.openEditDialog(name);
        await expect(dialog.companyNameInput).toHaveValue(name);
        await dialog.fill({ name: renamed });
        await dialog.submit();
        await expect(dialog.root).toBeHidden();
        await companies.search(renamed);
        await expect(companies.row(renamed)).toBeVisible();
        await expect(companies.row(name)).toBeHidden();
      });

      await test.step('แก้ทั้งชื่อและ Main Company พร้อมกัน', async () => {
        await companies.editCompany(renamed, { name: finalName, mainCompany: 'BCP' });
        await companies.search(finalName);
        await expect(companies.mainCompanyOf(finalName)).toHaveText('BCP');
      });

      await test.step('TS03-TC03 บริษัทลูกแสดงชื่อ Main Company ใหม่', async () => {
        await companies.search(child);
        await expect(companies.mainCompanyOf(child)).toHaveText(finalName);
      });

      await test.step('TS03-TC03 ตัวกรอง Company ในหน้า User Management แสดงชื่อล่าสุด', async () => {
        await users.goto();
        await users.companyFilter.trigger.click();
        await expect(users.companyFilter.option(finalName)).toBeVisible();
        await expect(users.companyFilter.option(name)).toBeHidden();
        await expect(users.companyFilter.option(renamed)).toBeHidden();
      });

      await test.step('Create log 2 รายการ (บริษัทแม่และบริษัทลูก)', async () => {
        await expectNewLog(logs, adminLogs('Create'), createsBefore, 2);
      });

      await test.step('View log และ Edit log 1 รายการต่อการ Save', async () => {
        await expectNewLog(logs, adminLogs('View'), before.views);
        // Main Company to BBGI, to BCPG, cleared, then the name, then the name and Main Company together
        await expectNewLog(logs, adminLogs('Edit'), before.edits, 5);
      });
    },
  );
});
