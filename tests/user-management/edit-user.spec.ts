import type { Page } from '@playwright/test';
import { test, expect } from '@fixtures';
import { credentialsFor } from '@config/auth';
import { testUsers } from '@config/test-users';
import { expectNewLog } from '@helpers/activity-log';
import { resetTestUsers } from '@helpers/test-users';
import type { LogQuery } from '@pages/activity-log.page';
import { TOAST_USER_EDITED, UserManagementPage } from '@pages/user-management.page';

const unassigned = () => testUsers.unassigned[0];

/** Opens the User Management page as the Super user (BCP only) and searches `email` */
async function superUserSearch(openAs: (role: 'super-user') => Promise<Page>, email: string) {
  const superUser = new UserManagementPage(await openAs('super-user'));
  await superUser.goto();
  await superUser.search(email);
  return superUser;
}

/** What the Company field shows for a System Admin on UAT (the sheet has "All Company (System Admin)") */
const ALL_COMPANIES = 'All Companies';

test.beforeEach(async ({ userManagementPage: users }) => {
  await users.goto();
});

test.afterEach(async ({ openAs }) => {
  await resetTestUsers(openAs);
});

test.describe('TS02-TC02 ตรวจสอบช่อง Email และ Name ของผู้ใช้งานที่ sync มา', () => {
  test('ช่อง Email และ Name แก้ไขไม่ได้', async ({ userManagementPage: users }) => {
    const dialog = users.editDialog;

    await users.openEditDialog(unassigned());

    await expect(dialog.emailInput).toHaveValue(unassigned());
    await expect(dialog.emailInput).toBeDisabled();
    await expect(dialog.nameInput).toBeDisabled();
  });
});

test.describe('TS03-TC01 System Admin : กำหนด Role,Company ให้ผู้ใช้งาน (User)', () => {
  test('เปิด modal Edit User Detail ของผู้ใช้ Unassigned เห็นค่าเริ่มต้นครบ', async ({
    userManagementPage: users,
  }) => {
    const dialog = users.editDialog;

    await users.openEditDialog(unassigned());

    await expect(dialog.root).toBeVisible();
    await expect(dialog.roleSelect).toHaveText('End User');
    await expect(dialog.companySelect).toContainText('Select Company');
    await expect(dialog.accountStatusToggle).toBeDisabled();
    await expect(dialog.cancelButton).toBeVisible();
    await expect(dialog.saveButton).toBeDisabled();
  });

  test(
    'กำหนด End User + BCP แล้วเป็น Pending รออนุมัติ',
    { tag: '@smoke' },
    async ({ userManagementPage: users, openAs }) => {
      const email = unassigned();
      const dialog = users.editDialog;

      await users.openEditDialog(email);
      await dialog.fill({ role: 'End User', companies: ['BCP'] });
      await dialog.saveButton.click();
      await expect(dialog.confirm.root).toBeVisible();
      await dialog.confirm.confirmButton.click();

      await expect(users.toast.withTitle(TOAST_USER_EDITED)).toBeVisible();
      await expect(users.cell(email, 'Role')).toHaveText('End User');
      await expect(users.cell(email, 'Company')).toHaveText('BCP');
      await expect(users.cell(email, 'Status')).toHaveText('Pending');
      await expect(users.cell(email, 'Activation')).toHaveText('Inactive');

      await test.step('Super user BCP เห็นผู้ใช้ในรายการรออนุมัติ', async () => {
        const superUser = new UserManagementPage(await openAs('super-user'));
        await superUser.goto();
        await superUser.search(email);
        await expect(superUser.approveButtonOf(email)).toBeVisible();
      });
    },
  );

  test('กด Cancel ใน modal ยืนยัน กลับสู่ modal Edit โดยไม่บันทึก', async ({ userManagementPage: users }) => {
    const email = unassigned();
    const dialog = users.editDialog;
    await users.openEditDialog(email);
    await dialog.fill({ role: 'End User', companies: ['BCP'] });
    await dialog.saveButton.click();

    await dialog.confirm.cancelButton.click();

    await expect(dialog.confirm.root).toBeHidden();
    await expect(dialog.root).toBeVisible();
    await dialog.cancelButton.click();
    await expect(users.cell(email, 'Status')).toHaveText('-');
  });

  test('กด Cancel ใน modal Edit ปิดโดยไม่บันทึก', async ({ userManagementPage: users }) => {
    const email = unassigned();
    const dialog = users.editDialog;
    await users.openEditDialog(email);
    await dialog.fill({ role: 'Uploader', companies: ['BCPG'] });

    await dialog.cancelButton.click();

    await expect(dialog.root).toBeHidden();
    await expect(users.cell(email, 'Role')).toHaveText('-');
  });

  test('บันทึก View log ตอนเปิด modal และ Edit log ตอนบันทึก', async ({
    userManagementPage: users,
    activityLogPage: logs,
  }) => {
    const email = unassigned();
    const admin = credentialsFor('system-admin').email;
    const views = { email: admin, activity: 'View', object: 'User' } satisfies LogQuery;
    const edits = { email: admin, activity: 'Edit', object: 'User' } satisfies LogQuery;
    const viewsBefore = await logs.count(views);
    const editsBefore = await logs.count(edits);
    await users.goto();

    await users.editUser(email, { role: 'End User', companies: ['BCP'] });
    await expect(users.toast.withTitle(TOAST_USER_EDITED)).toBeVisible();

    await expectNewLog(logs, edits, editsBefore);
    await expectNewLog(logs, views, viewsBefore);
  });
});

test.describe('TS03-TC02 ตรวจสอบการเลือก Company ตาม Role', () => {
  test.beforeEach(async ({ userManagementPage: users }) => {
    await users.openEditDialog(unassigned());
  });

  for (const role of ['End User', 'Super User', 'Uploader'] as const) {
    test(`Role = ${role} ต้องเลือก Company ก่อน Save`, async ({ userManagementPage: users }) => {
      const dialog = users.editDialog;

      await dialog.setRole(role);
      await expect(dialog.companySelect).toContainText('Select Company');
      await expect(dialog.saveButton).toBeDisabled();

      await dialog.setCompanies(['BCP']);
      await expect(dialog.saveButton).toBeEnabled();
    });
  }

  test('Role = System Admin แสดง All Company และ Save กดได้ทันที', async ({ userManagementPage: users }) => {
    const dialog = users.editDialog;

    await dialog.setRole('System Admin');

    await expect(dialog.companySelect).toContainText(ALL_COMPANIES);
    await expect(dialog.companySelect).toBeDisabled();
    await expect(dialog.saveButton).toBeEnabled();
  });

  test('เลือกได้หลาย Company และแสดงทุกบริษัทที่เลือก', async ({ userManagementPage: users }) => {
    const dialog = users.editDialog;

    await dialog.setCompanies(['BCP', 'BCPG', 'BBGI']);

    await expect(dialog.companySelect).toContainText('BCP, BCPG, BBGI');
  });

  test('กดกากบาท ล้าง Company ที่เลือกทั้งหมด', async ({ userManagementPage: users }) => {
    const dialog = users.editDialog;
    await dialog.setCompanies(['BCP', 'BCPG']);

    await dialog.companyClearButton.click();

    await expect(dialog.companySelect).toContainText('Select Company');
    await expect(dialog.saveButton).toBeDisabled();
  });

  test('พิมพ์ค้นหาใน Dropdown Company แสดงเฉพาะที่ตรง', async ({ userManagementPage: users }) => {
    const dialog = users.editDialog;

    await dialog.searchCompany('BCPG');

    await expect(dialog.companyOption('BCPG')).toBeVisible();
    await expect(dialog.companyOption('BBGI')).toBeHidden();
  });

  test('เลือกเกิน 4 บริษัท แสดง badge "+n"', async ({ page, userManagementPage: users }) => {
    const dialog = users.editDialog;
    // The seed companies plus the AUTO ones left by the Company Management tests make sure there are more than 4
    await dialog.companySelect.click();
    const companies = (await dialog.companyOptions.allTextContents()).slice(0, 5);
    await page.keyboard.press('Escape');
    // eslint-disable-next-line playwright/no-skipped-test -- UAT has only the 3 seed companies until more are added
    test.skip(companies.length < 5, `UAT has ${companies.length} companies: the "+n" badge needs 5`);

    await dialog.setCompanies(companies);

    await expect(dialog.companySelect).toContainText(companies.slice(0, 4).join(', '));
    await expect(dialog.companySelect).toContainText('+1');
  });
});

test.describe('TS03-TC03 การกำหนด Role = System Admin ไม่ต้องรออนุมัติ', () => {
  // Uses up one pool user: a System Admin can't go back to Unassigned. "Pending → System Admin" (TS03-TC04) is manual
  test(
    'ผู้ใช้ Unassigned เป็น System Admin แล้ว Approved + Active ทันที',
    { tag: '@uses-up-users' },
    async ({ userManagementPage: users, openAs }) => {
      const [email] = await users.takeUnassigned(testUsers.pool, 1);
      await users.openEditDialog(email);
      await users.editDialog.setRole('System Admin');
      await expect(users.editDialog.companySelect).toContainText(ALL_COMPANIES);

      await users.editDialog.saveAndConfirm();

      await expect(users.toast.withTitle(TOAST_USER_EDITED)).toBeVisible();
      await expect(users.cell(email, 'Company')).toHaveText(/All Company/);
      await expect(users.cell(email, 'Status')).toHaveText('Approved');
      await expect(users.cell(email, 'Activation')).toHaveText('Active');

      await test.step('ไม่อยู่ในรายการรออนุมัติของ Super user', async () => {
        const superUser = new UserManagementPage(await openAs('super-user'));
        await superUser.goto();
        await superUser.search(email);
        await expect(superUser.approveButtonOf(email)).toBeHidden();
      });
    },
  );
});

test.describe('TS03-TC04 การแก้ไข Role / Company ของผู้ใช้งาน', () => {
  test('ผู้ใช้ Approved แก้ Role และ Company แล้วยังเป็น Approved', async ({ userManagementPage: users }) => {
    const email = testUsers.approved;

    await users.editUser(email, { role: 'Super User', companies: ['BCP', 'BCPG'] });

    await expect(users.toast.withTitle(TOAST_USER_EDITED)).toBeVisible();
    await expect(users.cell(email, 'Role')).toHaveText('Super User');
    // In the order they were saved, not sorted
    await expect(users.cell(email, 'Company')).toHaveText(/^(BCP, BCPG|BCPG, BCP)$/);
    await expect(users.cell(email, 'Status')).toHaveText('Approved');
  });

  test('ผู้ใช้ Approved เปลี่ยนเฉพาะ Role แล้ว Company เดิมยังอยู่', async ({ userManagementPage: users }) => {
    const email = testUsers.approved;

    await users.openEditDialog(email);
    await users.editDialog.setRole('Super User');
    await expect(users.editDialog.companySelect).toContainText('BCP');
    await users.editDialog.saveAndConfirm();

    await expect(users.cell(email, 'Company')).toHaveText('BCP');
    await expect(users.cell(email, 'Status')).toHaveText('Approved');
  });

  test('ผู้ใช้ Approved เป็น System Admin แล้วกลับเป็น End User ต้องเลือก Company ใหม่ และยัง Approved', async ({
    userManagementPage: users,
    openAs,
  }) => {
    const email = testUsers.approved;
    const superUser = new UserManagementPage(await openAs('super-user'));
    const superUserSees = async () => {
      await superUser.goto();
      await superUser.search(email);
      return superUser.row(email);
    };

    await test.step('End User → System Admin: Company = All Company, ยัง Approved และ Super user BCP ไม่เห็นแล้ว', async () => {
      await users.editUser(email, { role: 'System Admin' });
      await expect(users.cell(email, 'Company')).toHaveText(/^All/);
      await expect(users.cell(email, 'Status')).toHaveText('Approved');
      await expect(await superUserSees()).toBeHidden();
    });

    await test.step('System Admin → End User: ต้องเลือก Company ก่อน Save, ยัง Approved และ Super user BCP เห็น', async () => {
      await users.openEditDialog(email);
      await users.editDialog.setRole('End User');
      await expect(users.editDialog.companySelect).toContainText('Select Company');
      await expect(users.editDialog.saveButton).toBeDisabled();
      await users.editDialog.setCompanies(['BCP']);
      await users.editDialog.saveAndConfirm();
      await expect(users.cell(email, 'Company')).toHaveText('BCP');
      await expect(users.cell(email, 'Status')).toHaveText('Approved');
      await expect(await superUserSees()).toBeVisible();
    });
  });

  // The sheet adds BCPG and has its Super user see the user; the UAT Super user is BCP, so the user leaves BCP first
  test('ผู้ใช้ Approved ย้ายออกจาก BCP แล้ว Super user BCP ไม่เห็น เพิ่ม BCP กลับแล้วเห็น', async ({
    userManagementPage: users,
    openAs,
  }) => {
    const email = testUsers.approved;

    await users.editUser(email, { companies: ['BCPG'] });
    await expect(users.cell(email, 'Company')).toHaveText('BCPG');
    await expect((await superUserSearch(openAs, email)).row(email)).toBeHidden();

    await users.editUser(email, { companies: ['BCPG', 'BCP'] });
    await expect(users.cell(email, 'Status')).toHaveText('Approved');
    await expect((await superUserSearch(openAs, email)).row(email)).toBeVisible();
  });
});

test.describe('TS03-TC04 การแก้ไข Role / Company ของผู้ใช้ Pending', () => {
  test('ผู้ใช้ Pending แก้ Role / Company แล้วยังเป็น Pending และ Super user BCP ไม่เห็นแล้ว', async ({
    userManagementPage: users,
    openAs,
  }) => {
    const email = unassigned();
    await users.editUser(email, { role: 'End User', companies: ['BCP'] });
    await expect(users.cell(email, 'Status')).toHaveText('Pending');
    await expect((await superUserSearch(openAs, email)).approveButtonOf(email)).toBeVisible();

    await users.editUser(email, { role: 'Super User', companies: ['BCPG'] });

    await expect(users.cell(email, 'Role')).toHaveText('Super User');
    await expect(users.cell(email, 'Company')).toHaveText('BCPG');
    await expect(users.cell(email, 'Status')).toHaveText('Pending');
    await expect((await superUserSearch(openAs, email)).row(email)).toBeHidden();
  });

  // The sheet's "Super user of the new company sees the user", with BCP as the new company
  test('ผู้ใช้ Pending ย้ายจาก BCPG มา BCP แล้ว Super user BCP เห็นในรายการรออนุมัติ', async ({
    userManagementPage: users,
    openAs,
  }) => {
    const email = unassigned();
    await users.editUser(email, { role: 'End User', companies: ['BCPG'] });
    await expect(users.cell(email, 'Status')).toHaveText('Pending');
    await expect((await superUserSearch(openAs, email)).row(email)).toBeHidden();

    await users.editUser(email, { companies: ['BCP'] });

    await expect(users.cell(email, 'Status')).toHaveText('Pending');
    await expect((await superUserSearch(openAs, email)).approveButtonOf(email)).toBeVisible();
  });
});

test.describe('TS03-TC05 ตรวจสอบ Account Status toggle ตามสถานะผู้ใช้งาน', () => {
  test('ผู้ใช้ Unassigned toggle กดไม่ได้', async ({ userManagementPage: users }) => {
    await users.openEditDialog(unassigned());

    await expect(users.editDialog.accountStatusToggle).toBeDisabled();
  });

  test('ผู้ใช้ Pending toggle กดไม่ได้', async ({ userManagementPage: users }) => {
    await users.editUser(unassigned(), { role: 'End User', companies: ['BCP'] });

    await users.openEditDialog(unassigned());

    await expect(users.editDialog.accountStatusToggle).toBeDisabled();
  });

  test('ผู้ใช้ Approved toggle กดได้', async ({ userManagementPage: users }) => {
    await users.openEditDialog(testUsers.approved);

    await expect(users.editDialog.accountStatusToggle).toBeEnabled();
  });
});
