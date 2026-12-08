import { test, expect, todo } from '@fixtures';
import { credentialsFor } from '@config/auth';
import { testUsers } from '@config/test-users';
import { expectPaging, expectSearchFromPage2 } from '@helpers/pagination';
import { resetTestUsers } from '@helpers/test-users';
import { uniqueName } from '@helpers/test-data';
import { isSorted } from '@helpers/table';
import { expectLogged, expectNewLog } from '@helpers/activity-log';
import type { LogQuery } from '@pages/activity-log.page';
import { COLUMNS, ROLE_NAMES, type Column } from '@pages/user-management.page';

/** Default order of the Status column: Unassigned ("-") first, then Pending, then Approved */
const STATUS_ORDER = ['-', 'Pending', 'Approved'];

test.beforeEach(async ({ userManagementPage: users }) => {
  await users.goto();
});

test.describe('TS01-TC01 System Admin สามารถเห็นหน้า User Management', () => {
  test(
    'เปิดจากเมนู Sidebar แล้วเห็นหน้า User Management ครบ',
    { tag: '@smoke' },
    async ({ page, userManagementPage: users }) => {
      await page.goto('/');
      await users.sidebar.open('User Management');

      await expect(page).toHaveURL(/\/dashboard\/users/);
      await expect(users.heading).toBeVisible();
      await expect(users.uploadBatchButton).toBeVisible();
      await expect(users.searchInput).toBeVisible();
      await expect(users.statusFilter.trigger).toBeVisible();
      await expect(users.roleFilter.trigger).toBeVisible();
      await expect(users.companyFilter.trigger).toBeVisible();
      for (const column of COLUMNS) await expect(users.columnHeader(column)).toBeVisible();
      await expect(users.pagination.rowsPerPage).toContainText('20');
    },
  );

  test('ผู้ใช้ตั้งต้น System Admin และ Super user เป็น Approved และ Active', async ({
    userManagementPage: users,
  }) => {
    for (const role of ['system-admin', 'super-user'] as const) {
      const { email } = credentialsFor(role);

      await test.step(role, async () => {
        await users.search(email);
        await expect(users.cell(email, 'Status')).toHaveText('Approved');
        await expect(users.cell(email, 'Activation')).toHaveText('Active');
      });
    }
  });

  test('เห็นผู้ใช้งานทุกบริษัท รวมผู้ใช้ที่ยังไม่มี Company', async ({ userManagementPage: users }) => {
    // Unassigned users sort first (TS01-TC02), so the first page has at least one when any exist
    await expect.poll(() => users.columnTexts('Company')).toContain('-');

    for (const company of ['BCP', 'BCPG', 'BBGI']) {
      await test.step(company, async () => {
        await users.companyFilter.select(company);
        await expect(users.rows.first()).toBeVisible();
        await users.companyFilter.reset();
      });
    }
  });

  test.describe('ผู้ใช้หลาย Company', () => {
    // eslint-disable-next-line playwright/no-skipped-test -- changes a test user, so only with one in .env
    test.skip(!process.env.USER_APPROVED_EMAIL, 'Needs USER_APPROVED_EMAIL in .env');

    test.afterEach(async ({ openAs }) => {
      await resetTestUsers(openAs);
    });

    test('คอลัมน์ Company แสดง 2 บริษัทและ badge "+n" สำหรับที่เหลือ', async ({ userManagementPage: users }) => {
      const email = testUsers.approved;

      await users.editUser(email, { role: 'End User', companies: ['BCP', 'BCPG', 'BBGI'] });

      await users.search(email);
      await expect(users.cell(email, 'Company')).toContainText('BCP, BCPG');
      await expect(users.cell(email, 'Company')).toContainText('+1');
    });
  });

  // Jira CBM-24 still has Access logs waiting for dev to confirm
  test('บันทึก Access log เมื่อเข้าหน้า', async ({ userManagementPage: users, activityLogPage: logs }) => {
    const query = {
      email: credentialsFor('system-admin').email,
      activity: 'Access',
      object: 'User management',
    } satisfies LogQuery;
    const before = await logs.count(query);

    await users.goto();
    await expect(users.heading).toBeVisible();

    await expect(await expectNewLog(logs, query, before, 'accessed User management')).toBeVisible();
  });
});

test.describe('TS01-TC02 ตรวจสอบการเรียงลำดับ default ของรายการผู้ใช้งาน', () => {
  test('เรียง Unassigned → Pending → Approved', async ({ userManagementPage: users }) => {
    await expect(users.rows.first()).toBeVisible();

    const ranks = (await users.columnTexts('Status')).map((status) => STATUS_ORDER.indexOf(status));

    expect(ranks).not.toContain(-1);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
});

test.describe('TS01-TC03 การค้นหาและกรองผู้ใช้งาน', () => {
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

  // UAT may have no Pending user: then the filter shows "Search not found", which is right too
  test('กรอง Status = Pending แสดงเฉพาะ Pending', async ({ userManagementPage: users }) => {
    await users.statusFilter.select('Pending');

    await expect(users.rows.first().or(users.emptyState.title)).toBeVisible();
    await expect
      .poll(async () => (await users.columnTexts('Status')).every((s) => s === 'Pending'))
      .toBe(true);
  });

  test('ตัวกรอง Role มีครบ 4 Role และกรอง Uploader ได้', async ({ page, userManagementPage: users }) => {
    await users.roleFilter.trigger.click();
    await expect(users.roleFilter.options).toHaveText([...ROLE_NAMES]);
    await page.keyboard.press('Escape');

    await users.roleFilter.select('Uploader');

    // UAT may have no Uploader yet: then the filter shows "Search not found", which is right too
    await expect(users.rows.first().or(users.emptyState.title)).toBeVisible();
    await expect
      .poll(async () => (await users.columnTexts('Role')).every((r) => r === 'Uploader'))
      .toBe(true);
  });

  test('กรอง Company = BCPG แสดงผู้ใช้ที่มี BCPG รวมผู้ใช้หลายบริษัท', async ({ userManagementPage: users }) => {
    await users.companyFilter.select('BCPG');

    // A user with more than 2 companies shows "+n", so BCPG may be hidden in the badge; only those that show all are checked
    await expect
      .poll(async () =>
        (await users.columnTexts('Company')).filter((c) => !/\+\d+/.test(c)).every((c) => c.includes('BCPG')),
      )
      .toBe(true);
  });

  test('ค้นหาและกรองพร้อมกัน แสดงผลตามทุกเงื่อนไข', async ({ userManagementPage: users }) => {
    const { email } = credentialsFor('super-user');

    await users.search(email);
    await users.statusFilter.select('Approved');
    await users.roleFilter.select('Super User');

    await expect(users.row(email)).toBeVisible();
    await users.statusFilter.select('Pending');
    await expect(users.emptyState.title).toBeVisible();
  });

  test('ค้นหาคำที่ไม่มีในระบบ แสดง Search not found และ Reset Filters ล้างทุกเงื่อนไข', async ({
    userManagementPage: users,
  }) => {
    await users.statusFilter.select('Approved');
    await users.search(uniqueName('NotFound'));

    await expect(users.emptyState.title).toBeVisible();
    await expect(users.emptyState.message).toBeVisible();
    await expect(users.rows).toHaveCount(0);

    await users.emptyState.resetFiltersButton.click();

    await expect(users.searchInput).toBeEmpty();
    await expect(users.statusFilter.trigger).toContainText('All Statuses');
    await expect(users.rows.first()).toBeVisible();
  });

  test('เลือกค่าใหม่ แทนค่าเดิมในตัวกรอง', async ({ userManagementPage: users }) => {
    await users.roleFilter.select('Super User');

    await users.roleFilter.select('System Admin');

    await expect(users.roleFilter.trigger).toContainText('System Admin');
    await expect(users.roleFilter.trigger).not.toContainText('Super User');
    await expect
      .poll(async () => new Set(await users.columnTexts('Role')))
      .toEqual(new Set(['System Admin']));
  });

  // The sheet has a clear (x) button; UAT has none, so the filter is reset with its "All Roles" option
  test('เลือก All Roles ล้างตัวเลือกกลับเป็นค่าเริ่มต้น', async ({ userManagementPage: users }) => {
    // Page 1 may hold only Unassigned users (they sort first), so compare the totals instead of the roles shown
    await expect(users.rows.first()).toBeVisible();
    const total = await users.pagination.total();
    await users.roleFilter.select('System Admin');
    await expect.poll(() => users.pagination.total()).toBeLessThan(total);

    await users.roleFilter.reset();

    await expect(users.roleFilter.trigger).toContainText('All Roles');
    await expect.poll(() => users.pagination.total()).toBe(total);
  });

  test('บันทึก Search log พร้อมคำค้น ตัวกรอง และจำนวนผลลัพธ์', async ({
    userManagementPage: users,
    activityLogPage: logs,
  }) => {
    const keyword = uniqueName('NotFound');
    await users.statusFilter.select('Approved');
    await users.search(keyword);
    await expect(users.emptyState.title).toBeVisible();

    const log = await expectLogged(
      logs,
      { email: credentialsFor('system-admin').email, activity: 'Search', object: 'User management' },
      `"${keyword}"`,
    );

    await expect(log).toContainText('status "Approved"');
    await expect(log).toContainText('found 0 result(s)');
  });
});

test.describe('TS01-TC04 ตรวจสอบ Sorting และ Pagination รายการผู้ใช้งาน', () => {
  // Company holds "+n" badges and Created Date needs its format; both are compared once seen on the real page
  const TEXT_COLUMNS: Column[] = ['Email', 'Name', 'Role', 'Status', 'Activation'];

  for (const column of TEXT_COLUMNS) {
    test(`เรียงตาม ${column} ได้ทั้ง 2 ทิศทาง`, async ({ userManagementPage: users }) => {
      await users.columnHeader(column).click();
      await expect.poll(async () => isSorted(await users.columnTexts(column), 'asc')).toBe(true);

      await users.columnHeader(column).click();
      await expect.poll(async () => isSorted(await users.columnTexts(column), 'desc')).toBe(true);
    });
  }

  todo('เรียงตาม Company และ Created Date (รอดูรูปแบบข้อมูลบนหน้าจริง)');

  // UAT has only a few Approved users, so the condition kept across pages is a search every synced user matches
  test('เปลี่ยน Rows per page และเปลี่ยนหน้าได้ถูกต้อง โดยตัวกรองยังอยู่', async ({ userManagementPage: users }) => {
    const keyword = '@bangchak.co.th';
    await users.search(keyword);

    await expectPaging(users.pagination, users.rows);

    await expect(users.searchInput).toHaveValue(keyword);
    expect((await users.columnTexts('Email')).every((e) => e.includes(keyword))).toBe(true);
  });

  test('อยู่หน้า 2 แล้วค้นหา กลับไปหน้า 1 ของผลลัพธ์', async ({ userManagementPage: users }) => {
    // Any user in the list will do: the shared End user is only searched for, never changed
    await expectSearchFromPage2(users.pagination, () => users.search(credentialsFor('end-user').email));
  });
});
