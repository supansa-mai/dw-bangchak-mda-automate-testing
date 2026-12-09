import { test, expect, todo } from '@fixtures';
import { SUPER_USER_COMPANIES, credentialsFor } from '@config/auth';
import { ENV_NAME } from '@config/environments';
import { expectNewLog } from '@helpers/activity-log';
import { dmyHmSortKey } from '@helpers/date';
import { sectionTemplate } from '@helpers/templates';
import { isSorted } from '@helpers/table';
import { uniqueName } from '@helpers/test-data';
import type { LogQuery } from '@pages/activity-log.page';
import { NOT_ON_UAT, ReportSectionPage, SORTABLE_SECTION_COLUMNS } from '@pages/report-section.page';

test.fixme(ENV_NAME === 'uat', NOT_ON_UAT);

const adminLogs = (activity: 'Access' | 'Search') =>
  ({
    email: credentialsFor('system-admin').email,
    activity,
    object: 'Report & Section template - Section',
  }) satisfies LogQuery;

test.describe('TS01-TC01 ผู้ใช้งานสามารถเห็นรายการ Section Template', () => {
  test('แท็บ Section Template มีปุ่มเพิ่ม ช่องค้นหา ตัวกรอง Company ตาราง และ pagination', async ({
    reportSectionPage: rs,
    sectionsToDelete,
  }) => {
    const section = sectionTemplate(['BCP']);
    sectionsToDelete.push(await rs.addSection(section));

    await rs.gotoSections();

    await expect(rs.addSectionTemplateButton).toBeVisible();
    await expect(rs.sections.searchInput).toBeVisible();
    await expect(rs.sections.companyFilter.trigger).toBeVisible();
    for (const column of SORTABLE_SECTION_COLUMNS)
      await expect(rs.sections.columnHeader(column)).toBeVisible();
    await rs.sections.search(section.name);
    await expect(rs.sections.cell(section.name, 'Company')).toHaveText('BCP');
    await expect(rs.sections.cell(section.name, 'Last Updated')).toHaveText(
      /^\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/,
    );
    await expect(rs.sections.viewButtonOf(section.name)).toBeVisible();
    await expect(rs.sections.editButtonOf(section.name)).toBeVisible();
    await expect(rs.sections.deleteButtonOf(section.name)).toBeVisible();
    await expect(rs.pagination.rowsPerPage).toHaveText('20');
    await expect(rs.pagination.range).toBeVisible();
  });

  test('บันทึก Access log เมื่อเปิดแท็บ', async ({ reportSectionPage: rs, activityLogPage: logs }) => {
    const before = await logs.count(adminLogs('Access'));

    await rs.gotoSections();

    await expectNewLog(logs, adminLogs('Access'), before);
  });

  test.describe('ค้นหา', () => {
    // Two sections share a unique word, so a partial and an exact keyword both have something to find
    let word: string;
    let names: string[];

    test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
      word = uniqueName('Index').replace(/\s+/g, '');
      names = [`${word} Summary`, `${word} Outlook`];
      for (const name of names) sectionsToDelete.push(await rs.addSection(sectionTemplate(['BCP'], name)));
      await rs.gotoSections();
    });

    test('ค้นหาบางส่วนและชื่อเต็ม แสดงเฉพาะ section ที่ตรง', async ({ reportSectionPage: rs }) => {
      await rs.sections.search(word);
      await expect(rs.sections.rows).toHaveCount(2);

      await rs.sections.search(names[0]);
      await expect(rs.sections.rows).toHaveCount(1);
      await expect(rs.sections.row(names[0])).toBeVisible();
    });

    test('ค้นหาคำที่ไม่มี แสดง Search not found และ Reset Filters ล้างคำค้น', async ({ reportSectionPage: rs }) => {
      await rs.sections.searchInput.fill(uniqueName('zzzz'));

      await expect(rs.sections.emptyState.title).toBeVisible();
      await expect(rs.sections.emptyState.message).toBeVisible();
      await rs.sections.emptyState.resetFiltersButton.click();
      await expect(rs.sections.searchInput).toBeEmpty();
      await expect(rs.sections.rows.first()).toBeVisible();
    });

    test('บันทึก Search log', async ({ reportSectionPage: rs, activityLogPage: logs }) => {
      const before = await logs.count(adminLogs('Search'));
      await rs.gotoSections();

      await rs.sections.search(word);

      await expectNewLog(logs, adminLogs('Search'), before);
    });
  });
});

test.describe('TS01-TC01 Section Template แยกตาม Company', () => {
  // One section per company set; RR-81: a section of several companies shows to a user of any of them
  let sections: Record<'bcp' | 'bcpg' | 'both', ReturnType<typeof sectionTemplate>>;

  test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
    sections = {
      bcp: sectionTemplate(['BCP']),
      bcpg: sectionTemplate(['BCPG']),
      both: sectionTemplate(['BCP', 'BCPG']),
    };
    for (const section of Object.values(sections)) sectionsToDelete.push(await rs.addSection(section));
  });

  test('Super user BCP เห็นเฉพาะ section ของ BCP และที่มี BCP ร่วม', async ({ openAs }) => {
    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.gotoSections();

    for (const { name } of [sections.bcp, sections.both]) {
      await superUser.sections.search(name);
      await expect(superUser.sections.row(name)).toBeVisible();
    }
    await superUser.sections.searchInput.fill(sections.bcpg.name);
    await expect(superUser.sections.emptyState.title).toBeVisible();
  });

  test('System Admin เห็น section ของทุกบริษัท', async ({ reportSectionPage: rs }) => {
    await rs.gotoSections();

    for (const { name, companies } of Object.values(sections)) {
      await rs.sections.search(name);
      await expect(rs.sections.cell(name, 'Company')).toHaveText(new RegExp(companies.join('.*')));
    }
  });

  test('ตัวกรอง Company ของ System Admin มีทุกบริษัทเรียง A-Z', async ({ reportSectionPage: rs }) => {
    await rs.gotoSections();

    await rs.sections.companyFilter.open();

    await expect(rs.sections.companyFilter.options).toContainText(['BBGI', 'BCP', 'BCPG']);
    await expect
      .poll(async () => isSorted(await rs.sections.companyFilter.options.allTextContents(), 'asc'))
      .toBe(true);
  });

  test('ตัวกรอง Company ของ Super user มีเฉพาะบริษัทที่สังกัด', async ({ openAs }) => {
    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.gotoSections();

    await superUser.sections.companyFilter.open();

    await expect(superUser.sections.companyFilter.options).toHaveText(SUPER_USER_COMPANIES);
  });

  test('เลือกบริษัทเดียว แสดงเฉพาะ section ที่มีบริษัทนั้น', async ({ reportSectionPage: rs }) => {
    await rs.gotoSections();

    await rs.sections.companyFilter.select(['BCPG']);

    await expect(rs.sections.rows.first()).toBeVisible();
    await expect
      .poll(async () => (await rs.sections.columnTexts('Company')).every((c) => c.includes('BCPG')))
      .toBe(true);
    await rs.sections.searchInput.fill(sections.bcp.name);
    await expect(rs.sections.emptyState.title).toBeVisible();
  });

  test('เลือกหลายบริษัท แสดง badge +1 และ section ของทุกบริษัทที่เลือก', async ({ reportSectionPage: rs }) => {
    await rs.gotoSections();

    await rs.sections.companyFilter.select(['BCP', 'BCPG']);

    await expect(rs.sections.companyFilter.trigger).toContainText('+1');
    for (const { name } of Object.values(sections)) {
      await rs.sections.search(name);
      await expect(rs.sections.row(name)).toBeVisible();
    }
  });
});

test.describe('TS01-TC02 ตรวจสอบการเรียงลำดับและการแบ่งหน้า Section Template', () => {
  let word: string;
  let names: string[];

  test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
    word = uniqueName('Sort').replace(/\s+/g, '');
    // Added in this order, so the last one has the newest Last Updated
    names = [`${word} Bravo`, `${word} Alpha`, `${word} Charlie`];
    for (const name of names) sectionsToDelete.push(await rs.addSection(sectionTemplate(['BCP'], name)));
    await rs.gotoSections();
    await rs.sections.search(word);
    await expect(rs.sections.rows).toHaveCount(names.length);
  });

  test('ค่าเริ่มต้นเรียงตาม Last Updated ล่าสุดก่อน', async ({ reportSectionPage: rs }) => {
    await expect.poll(() => rs.sections.columnTexts('Section Template Name')).toEqual([...names].reverse());
  });

  test('เรียงตาม Section Template Name ได้ทั้ง 2 ทิศทาง', async ({ reportSectionPage: rs }) => {
    await rs.sections.columnHeader('Section Template Name').click();
    await expect
      .poll(async () => isSorted(await rs.sections.columnTexts('Section Template Name'), 'asc'))
      .toBe(true);

    await rs.sections.columnHeader('Section Template Name').click();
    await expect
      .poll(async () => isSorted(await rs.sections.columnTexts('Section Template Name'), 'desc'))
      .toBe(true);
  });

  test('เรียงตาม Last Updated ได้ทั้ง 2 ทิศทาง', async ({ reportSectionPage: rs }) => {
    const keys = async () => (await rs.sections.columnTexts('Last Updated')).map(dmyHmSortKey);

    await rs.sections.columnHeader('Last Updated').click();
    await expect.poll(async () => isSorted(await keys(), 'asc')).toBe(true);

    await rs.sections.columnHeader('Last Updated').click();
    await expect.poll(async () => isSorted(await keys(), 'desc')).toBe(true);
  });

  // All three are added by the same System Admin, so Updated by is the same in every row
  todo('เรียงตาม Updated by ได้ทั้ง 2 ทิศทาง (ต้องมี section ที่แก้ล่าสุดโดยผู้ใช้หลายคน)');

  // Paging needs more than 20 section templates; adding 21 per run is too slow for the gain: tested by hand
  todo('เปลี่ยน Rows per page และเลื่อนหน้า / ค้นหาจากหน้า 2 (ต้องมี section template มากกว่า 20 รายการ)');
});
