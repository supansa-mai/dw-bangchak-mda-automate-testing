import { test, expect, todo } from '@fixtures';
import { SUPER_USER_COMPANIES, credentialsFor } from '@config/auth';
import { uniqueName } from '@helpers/test-data';
import { expectNewLog } from '@helpers/activity-log';
import { ActivityLogPage, type LogQuery } from '@pages/activity-log.page';
import { testUsers } from '@config/test-users';
import { resetTestUsers } from '@helpers/test-users';
import { COLUMNS, ROLE_NAMES, UserManagementPage } from '@pages/user-management.page';

test.use({ role: 'super-user' });

test.beforeEach(async ({ userManagementPage: users }) => {
  await users.goto();
});

test.describe('TS06-TC01 Super user สามารถเห็นหน้ารายการผู้ใช้งานของบริษัทตัวเอง', () => {
  test(
    'เปิดจากเมนู Sidebar แล้วเห็นหน้ารายการผู้ใช้ครบ',
    { tag: '@smoke' },
    async ({ page, userManagementPage: users }) => {
      await page.goto('/');
      await users.sidebar.open('User Management');

      await expect(users.bulk.selected).toHaveText('Selected 0 Items');
      await expect(users.bulk.approveButton).toBeDisabled();
      await expect(users.bulk.rejectButton).toBeDisabled();
      await expect(users.searchInput).toBeVisible();
      await expect(users.statusFilter.trigger).toBeVisible();
      await expect(users.roleFilter.trigger).toBeVisible();
      await expect(users.companyFilter.trigger).toBeVisible();
      await expect(users.bulk.selectAll).toBeVisible();
      for (const column of COLUMNS) await expect(users.columnHeader(column)).toBeVisible();
      await expect(users.uploadBatchButton).toBeHidden();
    },
  );

  test('ไม่เห็นผู้ใช้ Unassigned และเรียง Pending ก่อน Approved', async ({ userManagementPage: users }) => {
    await expect(users.rows.first()).toBeVisible();

    const statuses = await users.columnTexts('Status');

    expect(statuses).not.toContain('-');
    expect(statuses.slice(statuses.indexOf('Approved'))).not.toContain('Pending');
  });

  test('เห็นเฉพาะผู้ใช้ที่มี Company ร่วมกัน', async ({ userManagementPage: users }) => {
    await users.companyFilter.trigger.click();

    // Listed in no fixed order on UAT
    await expect(users.companyFilter.options).toHaveCount(SUPER_USER_COMPANIES.length);
    expect((await users.companyFilter.options.allInnerTexts()).sort()).toEqual(
      [...SUPER_USER_COMPANIES].sort(),
    );
    // Each user shares at least one company; with more than 2 companies the rest hide in "+n", but the 2 shown count
    const companies = await users.columnTexts('Company');
    expect(companies.every((c) => SUPER_USER_COMPANIES.some((own) => c.includes(own)))).toBe(true);
  });

  test('ผู้ใช้ Approved ไม่มีปุ่มแก้ไข checkbox และปุ่ม ✕ ✓', async ({ userManagementPage: users }) => {
    const { email } = credentialsFor('super-user');
    await users.search(email);

    await expect(users.cell(email, 'Status')).toHaveText('Approved');
    await expect(users.editButtonOf(email)).toBeHidden();
    await expect(users.checkboxOf(email)).toBeHidden();
    await expect(users.approveButtonOf(email)).toBeHidden();
    await expect(users.rejectButtonOf(email)).toBeHidden();
  });

  // "ผู้ใช้ Pending มี checkbox และปุ่ม ✕ ✓" is in approve-reject.spec.ts, which makes its own Pending user
  // The BCP side only: the other side needs a Super user of BCPG
  test.describe('ผู้ใช้ Pending หลายบริษัท', () => {
    test.afterEach(async ({ openAs }) => {
      await resetTestUsers(openAs);
    });

    test('ผู้ใช้ Pending ที่มี BCP และ BCPG แสดงให้ Super user BCP', async ({
      userManagementPage: users,
      openAs,
    }) => {
      const [email] = testUsers.unassigned;
      const admin = new UserManagementPage(await openAs('system-admin'));
      await admin.goto();
      await admin.ensureUser(email, { role: 'End User', companies: ['BCP', 'BCPG'] });

      await users.goto();
      await users.search(email);

      await expect(users.cell(email, 'Status')).toHaveText('Pending');
      await expect(users.approveButtonOf(email)).toBeVisible();
    });
  });

  todo('ผู้ใช้ Pending ที่มี BCP และ BCPG แสดงให้ Super user BCPG ด้วย (รอบัญชี Super user BCPG)');
});

test.describe('TS06-TC02 การค้นหาและกรองผู้ใช้งานในบริษัท', () => {
  // The sheet leaves System Admin out of the Super user's Role filter; UAT shows all 4 roles
  test('ตัวกรอง Role มีครบ 4 Role', async ({ userManagementPage: users }) => {
    await users.roleFilter.open();

    await expect(users.roleFilter.options).toHaveText([...ROLE_NAMES]);
  });

  test('กรอง Status = Pending แสดงเฉพาะ Pending', async ({ userManagementPage: users }) => {
    await users.statusFilter.select('Pending');

    await expect
      .poll(async () => (await users.columnTexts('Status')).every((status) => status === 'Pending'))
      .toBe(true);
  });

  test('ค้นหาด้วยอีเมลบางส่วน แสดงเฉพาะผู้ใช้ที่ตรง', async ({ userManagementPage: users }) => {
    const { email } = credentialsFor('super-user');
    const keyword = email.split('@')[0].slice(0, 5);

    await users.search(keyword);

    await expect(users.row(email)).toBeVisible();
    const emails = await users.columnTexts('Email');
    const names = await users.columnTexts('Name');
    expect(emails.every((e, i) => `${e} ${names[i]}`.toLowerCase().includes(keyword.toLowerCase()))).toBe(
      true,
    );
  });

  test('กรอง Role = Super User แสดงเฉพาะ Super User', async ({ userManagementPage: users }) => {
    await users.roleFilter.select('Super User');

    await expect.poll(async () => new Set(await users.columnTexts('Role'))).toEqual(new Set(['Super User']));
  });

  test('ค้นหาคำที่ไม่มีในระบบ แสดง Search not found', async ({ userManagementPage: users }) => {
    await users.search(uniqueName('NotFound'));

    await expect(users.emptyState.title).toBeVisible();
    await expect(users.rows).toHaveCount(0);
  });

  test('เลือกค่าใหม่ แทนค่าเดิมในตัวกรอง', async ({ userManagementPage: users }) => {
    await users.statusFilter.select('Pending');

    await users.statusFilter.select('Approved');

    await expect(users.statusFilter.trigger).toContainText('Approved');
    await expect(users.statusFilter.trigger).not.toContainText('Pending');
    await expect.poll(async () => new Set(await users.columnTexts('Status'))).toEqual(new Set(['Approved']));
  });

  // The sheet has a clear (x) button; UAT has none, so the filter is reset with its "All Statuses" option
  test('เลือก All Statuses ล้างตัวเลือกกลับเป็นค่าเริ่มต้น', async ({ userManagementPage: users }) => {
    await users.statusFilter.select('Approved');

    await users.statusFilter.reset();

    await expect(users.statusFilter.trigger).toContainText('All Statuses');
  });

  test('บันทึก Access และ Search log ของ Super user', async ({ userManagementPage: users, openAs }) => {
    const actor = credentialsFor('super-user').email;
    const adminLogs = new ActivityLogPage(await openAs('system-admin'));
    const access = { email: actor, activity: 'Access', object: 'User management' } satisfies LogQuery;
    const search = { email: actor, activity: 'Search', object: 'User management' } satisfies LogQuery;
    const accessBefore = await adminLogs.count(access);
    const searchBefore = await adminLogs.count(search);

    await users.goto();
    await users.search(uniqueName('NotFound'));
    await expect(users.emptyState.title).toBeVisible();

    await expectNewLog(adminLogs, access, accessBefore);
    await expectNewLog(adminLogs, search, searchBefore);
  });
});
