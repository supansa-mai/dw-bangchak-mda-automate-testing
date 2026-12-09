import type { Page } from '@playwright/test';
import { test, expect } from '@fixtures';
import { credentialsFor, type Role } from '@config/auth';
import { testUsers } from '@config/test-users';
import { expectNewLog } from '@helpers/activity-log';
import { resetTestUsers } from '@helpers/test-users';
import { ActivityLogPage, type LogQuery } from '@pages/activity-log.page';
import {
  TOAST_ALREADY_DECIDED,
  TOAST_USER_APPROVED,
  TOAST_USER_REJECTED,
  UserManagementPage,
} from '@pages/user-management.page';

test.use({ role: 'super-user' });

// Bulk cases use the 2 shared Unassigned users (the sheet has 3); the count only changes the wording
const BULK = 2;

const superUserLogs = (activity: 'Approve' | 'Reject'): LogQuery => ({
  email: credentialsFor('super-user').email,
  activity,
  object: 'User',
});

/** A System Admin assigns `emails` to `role` of BCP, so the Super user (BCP) sees them as Pending */
async function makePending(
  openAs: (role: Role) => Promise<Page>,
  emails: string[],
  role: 'End User' | 'Super User' = 'End User',
) {
  const admin = new UserManagementPage(await openAs('system-admin'));
  await admin.goto();
  // ensureUser: a user already Pending with these values would leave Save disabled
  for (const email of emails) await admin.ensureUser(email, { role, companies: ['BCP'] });
}

/** Users from the pool that are still Unassigned; approving them uses them up for good */
async function takeFromPool(openAs: (role: Role) => Promise<Page>, count: number) {
  const admin = new UserManagementPage(await openAs('system-admin'));
  await admin.goto();
  return admin.takeUnassigned(testUsers.pool, count);
}

test.afterEach(async ({ openAs }) => {
  await resetTestUsers(openAs);
});

test.describe('TS06-TC01 Super user สามารถเห็นหน้ารายการผู้ใช้งานของบริษัทตัวเอง (ผู้ใช้ Pending)', () => {
  test('ผู้ใช้ Pending มี checkbox และปุ่ม ✕ ✓ แต่ไม่มีปุ่มแก้ไข', async ({ userManagementPage: users, openAs }) => {
    const [email] = testUsers.unassigned;
    await makePending(openAs, [email]);
    await users.goto();

    await users.search(email);

    await expect(users.cell(email, 'Status')).toHaveText('Pending');
    await expect(users.checkboxOf(email)).toBeVisible();
    await expect(users.approveButtonOf(email)).toBeVisible();
    await expect(users.rejectButtonOf(email)).toBeVisible();
    await expect(users.editButtonOf(email)).toBeHidden();
  });
});

test.describe('TS07-TC01 Super user อนุมัติผู้ใช้งานทีละคน', () => {
  test('กด ✓ แสดง modal Approve และกด Cancel แล้วยังเป็น Pending', async ({
    userManagementPage: users,
    openAs,
  }) => {
    const [email] = testUsers.unassigned;
    await makePending(openAs, [email]);
    await users.goto();
    await users.search(email);

    await users.approveButtonOf(email).click();

    await expect(users.approveDialog.root).toHaveAccessibleName('Approve this user?');
    await expect(users.approveDialog.root).toContainText('This user will have access immediately.');
    await users.approveDialog.cancelButton.click();
    await expect(users.approveDialog.root).toBeHidden();
    await expect(users.cell(email, 'Status')).toHaveText('Pending');
  });

  // One pool user covers: approving a new Super user of the same company, the Approve log, and (TS07-TC02) a second
  // window that hadn't refreshed. The sheet has a Super user of BCPG approve first; a second window of the same
  // Super user is just as stale
  test(
    'กด Approve แล้ว Approved + Active บันทึก Approve log และหน้าจอที่ยังไม่ refresh อนุมัติซ้ำไม่ได้',
    { tag: '@uses-up-users' },
    async ({ userManagementPage: users, openAs }) => {
      const [email] = await takeFromPool(openAs, 1);
      const [stillPending] = testUsers.unassigned;
      await makePending(openAs, [email], 'Super User');
      await makePending(openAs, [stillPending]);
      const adminLogs = new ActivityLogPage(await openAs('system-admin'));
      const before = await adminLogs.count(superUserLogs('Approve'));

      const staleWindow = new UserManagementPage(await openAs('super-user'));
      await staleWindow.goto();
      await staleWindow.statusFilter.select('Pending');
      for (const pending of [email, stillPending]) await staleWindow.checkboxOf(pending).check();

      await users.goto();
      await users.search(email);
      await users.approveButtonOf(email).click();
      await users.approveDialog.confirmButton.click();

      await expect(users.toast.withTitle(TOAST_USER_APPROVED)).toBeVisible();
      await expect(users.cell(email, 'Status')).toHaveText('Approved');
      await expect(users.cell(email, 'Activation')).toHaveText('Active');

      await test.step('System Admin เห็น Approved + Active', async () => {
        const admin = new UserManagementPage(await openAs('system-admin'));
        await admin.goto();
        await admin.search(email);
        await expect(admin.cell(email, 'Status')).toHaveText('Approved');
        await expect(admin.cell(email, 'Activation')).toHaveText('Active');
      });

      await test.step('บันทึก Approve log', async () => {
        await expectNewLog(adminLogs, superUserLogs('Approve'), before);
      });

      await test.step('TS07-TC02 หน้าจอที่ยังไม่ refresh กด Approve (2) แสดง User Status Updated และไม่บันทึก', async () => {
        await staleWindow.bulk.approveButton.click();
        await staleWindow.approveDialog.confirmButton.click();
        await expect(staleWindow.statusUpdatedDialog.root).toBeVisible();
        await staleWindow.statusUpdatedDialog.refreshButton.click();
        await staleWindow.search(stillPending);
        await expect(staleWindow.cell(stillPending, 'Status')).toHaveText('Pending');
      });
    },
  );
});

test.describe('TS07-TC02 Super user อนุมัติผู้ใช้งานหลายคนพร้อมกัน', () => {
  test(`เลือก ${BULK} คน แสดง "Selected ${BULK} items" และ modal Approve ${BULK} users`, async ({
    userManagementPage: users,
    openAs,
  }) => {
    const emails = testUsers.unassigned;
    await makePending(openAs, emails);
    await users.goto();
    await users.statusFilter.select('Pending');
    await expect(users.bulk.approveButton).toBeDisabled();

    for (const email of emails) await users.checkboxOf(email).check();

    await expect(users.bulk.selected).toHaveText(`Selected ${BULK} Items`);
    await users.bulk.approveButton.click();
    await expect(users.approveDialog.root).toHaveAccessibleName(`Approve ${BULK} users?`);
    await expect(users.approveDialog.root).toContainText('These users will have access immediately.');
    // UAT labels it plain "Approve" (the sheet has "Approve (n)")
    await expect(users.approveDialog.confirmButton).toHaveText('Approve');
    await users.approveDialog.cancelButton.click();
    for (const email of emails) await expect(users.cell(email, 'Status')).toHaveText('Pending');
  });

  test('checkbox หัวตาราง เลือกเฉพาะแถว Pending ในหน้านั้น', async ({
    page,
    userManagementPage: users,
    openAs,
  }) => {
    await makePending(openAs, testUsers.unassigned);
    await users.goto();
    const pendingRows = users.rows.filter({ has: page.getByRole('checkbox') });
    await expect(pendingRows.first()).toBeVisible();

    await users.bulk.selectAll.check();

    await expect(users.bulk.selected).toHaveText(
      new RegExp(`^Selected ${await pendingRows.count()} Items?$`),
    );
  });

  test(
    `กด Approve (${BULK}) แล้วทุกคน Approved + Active และบันทึก log`,
    { tag: '@uses-up-users' },
    async ({ userManagementPage: users, openAs }) => {
      const emails = await takeFromPool(openAs, BULK);
      await makePending(openAs, emails);
      const adminLogs = new ActivityLogPage(await openAs('system-admin'));
      const before = await adminLogs.count(superUserLogs('Approve'));
      await users.goto();
      await users.statusFilter.select('Pending');
      for (const email of emails) await users.checkboxOf(email).check();

      await users.bulk.approveButton.click();
      await users.approveDialog.confirmButton.click();

      await expect(users.toast.withTitle(TOAST_USER_APPROVED)).toBeVisible();
      await expect(users.bulk.selected).toHaveText('Selected 0 Items');
      await users.goto();
      for (const email of emails) {
        await users.search(email);
        await expect(users.cell(email, 'Status')).toHaveText('Approved');
        await expect(users.cell(email, 'Activation')).toHaveText('Active');
      }

      await test.step('บันทึก Approve log', async () => {
        await expectNewLog(adminLogs, superUserLogs('Approve'), before);
      });
    },
  );

  // The sheet has one Super user approve and another reject. Here one rejects and a stale window then approves, so a
  // shared test user is never approved for good
  test('Super user คนหนึ่งปฏิเสธ อีกหน้าจอที่ยังไม่ refresh กด Approve คนเดียวกัน แจ้งว่าตัดสินไปแล้ว', async ({
    userManagementPage: users,
    openAs,
  }) => {
    const [email] = testUsers.unassigned;
    await makePending(openAs, [email]);
    const staleWindow = new UserManagementPage(await openAs('super-user'));
    await staleWindow.goto();
    await staleWindow.search(email);
    await expect(staleWindow.approveButtonOf(email)).toBeVisible();

    await users.goto();
    await users.search(email);
    await users.rejectUser(email);
    await expect(users.toast.withTitle(TOAST_USER_REJECTED)).toBeVisible();

    await staleWindow.approveButtonOf(email).click();
    await staleWindow.approveDialog.confirmButton.click();

    await expect(staleWindow.toast.withTitle(TOAST_ALREADY_DECIDED)).toBeVisible();
    await staleWindow.goto();
    await staleWindow.search(email);
    await expect(staleWindow.row(email)).toBeHidden();

    await test.step('System Admin เห็นผู้ใช้ยังเป็น Unassigned ไม่ถูก Approve', async () => {
      const admin = new UserManagementPage(await openAs('system-admin'));
      await admin.goto();
      await admin.search(email);
      await expect(admin.cell(email, 'Status')).toHaveText('-');
    });
  });
});

test.describe('TS08-TC01 Super user ปฏิเสธผู้ใช้งาน', () => {
  test('กด ✕ แสดง modal Reject และกด Cancel แล้วยังเป็น Pending', async ({
    userManagementPage: users,
    openAs,
  }) => {
    const [email] = testUsers.unassigned;
    await makePending(openAs, [email]);
    await users.goto();
    await users.search(email);

    await users.rejectButtonOf(email).click();

    await expect(users.rejectDialog.root).toHaveAccessibleName('Reject this user?');
    await expect(users.rejectDialog.root).toContainText('The user will be denied access to the system.');
    await users.rejectDialog.cancelButton.click();
    await expect(users.cell(email, 'Status')).toHaveText('Pending');
  });

  test(
    'กด Reject แล้วผู้ใช้หายจากรายการ และกลับเป็น Unassigned',
    { tag: '@smoke' },
    async ({ userManagementPage: users, openAs }) => {
      const [email] = testUsers.unassigned;
      await makePending(openAs, [email]);
      const adminLogs = new ActivityLogPage(await openAs('system-admin'));
      const before = await adminLogs.count(superUserLogs('Reject'));
      await users.goto();
      await users.search(email);

      await users.rejectUser(email);

      await expect(users.toast.withTitle(TOAST_USER_REJECTED)).toBeVisible();
      await expect(users.row(email)).toBeHidden();

      await test.step('System Admin เห็น Company, Role, Status เป็น "-" และ Inactive', async () => {
        const admin = new UserManagementPage(await openAs('system-admin'));
        await admin.goto();
        await admin.search(email);
        for (const column of ['Company', 'Role', 'Status'] as const) {
          await expect(admin.cell(email, column)).toHaveText('-');
        }
        await expect(admin.cell(email, 'Activation')).toHaveText('Inactive');
      });

      await test.step('System Admin ส่งขออนุมัติใหม่ได้ เป็น Pending อีกครั้ง', async () => {
        await makePending(openAs, [email]);
        await users.goto();
        await users.search(email);
        await expect(users.cell(email, 'Status')).toHaveText('Pending');
      });

      await test.step('บันทึก Reject log', async () => {
        await expectNewLog(adminLogs, superUserLogs('Reject'), before);
      });
    },
  );
});

test.describe('TS08-TC02 Super user ปฏิเสธผู้ใช้งานหลายคนพร้อมกัน', () => {
  test(`เลือก ${BULK} คนแล้ว Reject ทั้งหมดหายจากรายการ และบันทึก log`, async ({
    userManagementPage: users,
    openAs,
  }) => {
    const emails = testUsers.unassigned;
    await makePending(openAs, emails);
    const adminLogs = new ActivityLogPage(await openAs('system-admin'));
    const before = await adminLogs.count(superUserLogs('Reject'));
    await users.goto();
    await users.statusFilter.select('Pending');
    for (const email of emails) await users.checkboxOf(email).check();

    await users.bulk.rejectButton.click();
    await expect(users.rejectDialog.root).toHaveAccessibleName(`Reject ${BULK} users?`);
    await expect(users.rejectDialog.root).toContainText('These users will be denied access to the system.');
    await users.rejectDialog.confirmButton.click();

    await expect(users.toast.withTitle(TOAST_USER_REJECTED)).toBeVisible();
    for (const email of emails) await expect(users.row(email)).toBeHidden();

    await test.step('บันทึก Reject log', async () => {
      await expectNewLog(adminLogs, superUserLogs('Reject'), before);
    });
  });
});
