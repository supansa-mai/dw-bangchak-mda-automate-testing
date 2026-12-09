import { test, expect, todo } from '@fixtures';
import { SUPER_USER_COMPANIES, credentialsFor } from '@config/auth';
import { ENV_NAME } from '@config/environments';
import { expectNewLog } from '@helpers/activity-log';
import { isSorted } from '@helpers/table';
import { reportTemplate, sectionTemplate } from '@helpers/templates';
import { uniqueName } from '@helpers/test-data';
import type { LogQuery } from '@pages/activity-log.page';
import { NOT_ON_UAT, ReportSectionPage } from '@pages/report-section.page';

test.fixme(ENV_NAME === 'uat', NOT_ON_UAT);

const adminLogs = (activity: 'Access' | 'Search') =>
  ({
    email: credentialsFor('system-admin').email,
    activity,
    object: 'Report & Section template - Report',
  }) satisfies LogQuery;

// Each test adds one section (BCP and BCPG) for its templates to use
let section: string;

test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
  section = await rs.addSection(sectionTemplate(['BCP', 'BCPG']));
  sectionsToDelete.push(section);
});

test.describe('TS04-TC01 ผู้ใช้งานสามารถเห็นหน้า "Report&Section"', () => {
  test(
    'เปิดจากเมนู แสดงปุ่มเพิ่ม แท็บ (Report Template เป็นค่าเริ่มต้น) ช่องค้นหา ตัวกรอง และการ์ด',
    { tag: '@smoke' },
    async ({ page, reportSectionPage: rs, reportsToDelete }) => {
      const template = reportTemplate(['BCP', 'BCPG'], [section]);
      reportsToDelete.push(await rs.addReport(template));
      await page.goto('/');

      await rs.sidebar.open('Report&Section');

      await expect(rs.heading).toBeVisible();
      await expect(rs.addReportTemplateButton).toBeVisible();
      await expect(rs.reportTemplateTab).toHaveAttribute('aria-selected', 'true');
      await expect(rs.sectionTemplateTab).toBeVisible();
      await expect(rs.reports.searchInput).toBeVisible();
      await expect(rs.reports.companyFilter.trigger).toBeVisible();
      await expect(rs.pagination.rowsPerPage).toHaveText('20');
      await rs.reports.search(template.name);
      // A template of several companies lists them all: "BCP, BCPG | <name>"
      await expect(rs.reports.card(template.name)).toContainText(/(BCP, BCPG|BCPG, BCP) \| /);
      await expect(rs.reports.card(template.name)).toContainText(/\d{2}\/\d{2}\/\d{4}/);
      await expect(rs.reports.card(template.name).getByRole('img')).toBeVisible();
    },
  );

  test('กด meatball ของการ์ด แสดงเมนู Edit และ Delete', async ({ reportSectionPage: rs, reportsToDelete }) => {
    const template = reportTemplate(['BCP'], [section]);
    reportsToDelete.push(await rs.addReport(template));
    await rs.gotoReports();
    await rs.reports.search(template.name);

    await rs.reports.menuButtonOf(template.name).click();

    await expect(rs.reports.editMenuItem).toBeVisible();
    await expect(rs.reports.deleteMenuItem).toBeVisible();
  });

  for (const role of ['super-user', 'end-user'] as const) {
    test(`${role === 'super-user' ? 'Super user' : 'End user'} เข้าเมนู Report&Section และเห็นปุ่มเพิ่ม template`, async ({
      openAs,
    }) => {
      const user = new ReportSectionPage(await openAs(role));
      await user.gotoReports();

      await expect(user.addReportTemplateButton).toBeVisible();
      await expect(user.sectionTemplateTab).toBeVisible();
    });
  }

  todo('Uploader เข้าเมนู Report&Section ไม่ได้ (ยังไม่มีบัญชี Uploader)');

  test('บันทึก Access log เมื่อเข้าหน้า', async ({ reportSectionPage: rs, activityLogPage: logs }) => {
    const before = await logs.count(adminLogs('Access'));

    await rs.gotoReports();

    await expectNewLog(logs, adminLogs('Access'), before);
  });
});

test.describe('TS04-TC02 การค้นหาและกรอง Report Template', () => {
  test('ค้นหาชื่อ แสดงเฉพาะ template ที่ตรง และบันทึก Search log', async ({
    reportSectionPage: rs,
    activityLogPage: logs,
    reportsToDelete,
  }) => {
    const template = reportTemplate(['BCP'], [section]);
    reportsToDelete.push(await rs.addReport(template));
    const before = await logs.count(adminLogs('Search'));
    await rs.gotoReports();

    await rs.reports.search(template.name);

    await expect(rs.reports.cards).toHaveCount(1);
    await expect(rs.reports.card(template.name)).toBeVisible();
    await expectNewLog(logs, adminLogs('Search'), before);
  });

  test('ค้นหาคำที่ไม่มี แสดง not found', async ({ reportSectionPage: rs }) => {
    await rs.gotoReports();

    await rs.reports.searchInput.fill(uniqueName('zzzz'));

    await expect(rs.reports.emptyState.title).toBeVisible();
    await expect(rs.reports.cards).toHaveCount(0);
  });

  // DEV lists Thai names before Latin ones and "bcp" before "BCP": check what "A-Z" means with the BA
  test('Dropdown Company ของ System Admin มีทุกบริษัท เรียง A-Z และค้นหาได้', async ({ reportSectionPage: rs }) => {
    await rs.gotoReports();

    await rs.reports.companyFilter.open();
    await expect(rs.reports.companyFilter.options).toContainText(['BBGI', 'BCP', 'BCPG']);
    await expect
      .poll(async () => isSorted(await rs.reports.companyFilter.options.allTextContents(), 'asc'))
      .toBe(true);

    await rs.reports.companyFilter.search('BCPG');
    await expect(rs.reports.companyFilter.options).toHaveText(['BCPG']);
  });

  test('Dropdown Company ของ Super user มีเฉพาะบริษัทที่สังกัด', async ({ openAs }) => {
    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.gotoReports();

    await superUser.reports.companyFilter.open();

    await expect(superUser.reports.companyFilter.options).toHaveText(SUPER_USER_COMPANIES);
  });

  test.describe('กรองตาม Company', () => {
    let bcp: string;
    let bcpg: string;

    test.beforeEach(async ({ reportSectionPage: rs, reportsToDelete }) => {
      bcp = await rs.addReport(reportTemplate(['BCP'], [section]));
      bcpg = await rs.addReport(reportTemplate(['BCPG'], [section]));
      reportsToDelete.push(bcp, bcpg);
      await rs.gotoReports();
    });

    test('เลือกบริษัทเดียว แสดงเฉพาะ template ของบริษัทนั้น', async ({ reportSectionPage: rs }) => {
      await rs.reports.companyFilter.select(['BCPG']);

      await rs.reports.search(bcpg);
      await expect(rs.reports.card(bcpg)).toBeVisible();
      await rs.reports.searchInput.fill(bcp);
      await expect(rs.reports.emptyState.title).toBeVisible();
    });

    test('เลือกหลายบริษัท แสดง badge +1 และ template ของทุกบริษัทที่เลือก', async ({ reportSectionPage: rs }) => {
      await rs.reports.companyFilter.select(['BCP', 'BCPG']);

      await expect(rs.reports.companyFilter.trigger).toContainText('+1');
      for (const name of [bcp, bcpg]) {
        await rs.reports.search(name);
        await expect(rs.reports.card(name)).toBeVisible();
      }
    });
  });

  test('Super user BCP ไม่เห็น template ของ BCPG', async ({
    reportSectionPage: rs,
    openAs,
    reportsToDelete,
  }) => {
    const template = reportTemplate(['BCPG'], [section]);
    reportsToDelete.push(await rs.addReport(template));
    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.gotoReports();

    await superUser.reports.searchInput.fill(template.name);

    await expect(superUser.reports.emptyState.title).toBeVisible();
  });
});

// Needs no report template at all, which a shared env can't promise
todo('TS04-TC03 ยังไม่มี Report Template แสดง Empty State และปุ่มเพิ่ม (ต้องเป็น env ที่ไม่มี template)');

test.describe('TS04-TC04 ตรวจสอบการเรียงลำดับและการแบ่งหน้า Report Template', () => {
  test('การ์ดเรียงตามวันที่ update ล่าสุดก่อน', async ({ reportSectionPage: rs, reportsToDelete }) => {
    const word = uniqueName('Order').replace(/\s+/g, '');
    const names = [`${word} First`, `${word} Second`];
    for (const name of names)
      reportsToDelete.push(await rs.addReport(reportTemplate(['BCP'], [section], name)));
    await rs.gotoReports();

    await rs.reports.search(word);

    await expect(rs.reports.cards).toHaveCount(2);
    await expect(rs.reports.cards.first()).toContainText(names[1]);
  });

  // Paging needs more than 20 report templates; adding 21 per run is too slow for the gain: tested by hand
  todo('เปลี่ยน Rows per page และเลื่อนหน้า / ค้นหาจากหน้า 2 (ต้องมี report template มากกว่า 20 รายการ)');
});
