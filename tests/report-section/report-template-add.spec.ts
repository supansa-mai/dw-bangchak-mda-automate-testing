import { test, expect, todo } from '@fixtures';
import { credentialsFor } from '@config/auth';
import { ENV_NAME } from '@config/environments';
import { expectNewLog } from '@helpers/activity-log';
import { reportTemplate, sectionTemplate } from '@helpers/templates';
import { uniqueName } from '@helpers/test-data';
import type { LogQuery } from '@pages/activity-log.page';
import { TOAST_API_ERROR } from '@pages/components/toast.component';
import { NOT_ON_UAT, ReportSectionPage } from '@pages/report-section.page';
import { DESIGN_TABS, TOAST_REPORT_ADDED } from '@pages/report-template.components';

test.fixme(ENV_NAME === 'uat', NOT_ON_UAT);

const createLogs = {
  email: credentialsFor('system-admin').email,
  activity: 'Create',
  object: 'Report template',
} satisfies LogQuery;

test.describe('TS05-TC01 ผู้ใช้งานสามารถเห็นหน้า Add New Report Template (Step 1)', () => {
  test.beforeEach(async ({ reportSectionPage: rs }) => {
    await rs.openAddReport();
  });

  test('Step 1 มี stepper 3 ขั้น ช่องชื่อ Company และปุ่ม Next กดไม่ได้ตอนเริ่ม', async ({ reportSectionPage: rs }) => {
    const wizard = rs.reportWizard;

    await expect(wizard.steps.getByRole('listitem')).toHaveText([
      /Template Information/,
      /Section Template/,
      /Design & Layout/,
    ]);
    await expect(wizard.heading).toHaveText('Add New Report Template');
    await expect(wizard.nameInput).toHaveAttribute('placeholder', 'Enter Report Template Name');
    await expect(wizard.company.trigger).toHaveText('Select Company');
    await expect(wizard.backButton).toBeVisible();
    await expect(wizard.nextButton).toBeDisabled();
  });

  test('กรอกชื่ออย่างเดียว หรือเลือก Company อย่างเดียว ปุ่ม Next กดไม่ได้', async ({ reportSectionPage: rs }) => {
    const wizard = rs.reportWizard;

    await wizard.fillInformation({ name: 'MD&A รายไตรมาส' });
    await expect(wizard.nameInput).toHaveValue('MD&A รายไตรมาส');
    await expect(wizard.nextButton).toBeDisabled();

    await wizard.nameInput.clear();
    await wizard.fillInformation({ companies: ['BCP'] });
    await expect(wizard.nextButton).toBeDisabled();
  });

  test('Dropdown Company มีทุกบริษัท ค้นหาได้ และเลือกหลายบริษัทแสดงคั่นด้วยคอมม่า', async ({ reportSectionPage: rs }) => {
    const { company } = rs.reportWizard;

    await company.open();
    await expect(company.options).toContainText(['BBGI', 'BCP', 'BCPG']);
    await company.search('BCPG');
    await expect(company.options).toHaveText(['BCPG']);
    await company.close();

    await company.select(['BCP', 'BCPG']);

    await expect(company.trigger).toHaveText(/^(BCP, BCPG|BCPG, BCP)$/);
  });

  test('กด Cancel หลังกรอกข้อมูล แสดง modal ยืนยัน และกลับหน้ารายการเมื่อยืนยัน', async ({ reportSectionPage: rs }) => {
    const name = uniqueName('Report');
    await rs.reportWizard.fillInformation({ name });

    await rs.reportWizard.cancelButton.click();

    await expect(rs.reportWizard.cancelDialog.root).toBeVisible();
    await rs.reportWizard.cancelDialog.confirmButton.click();
    await expect(rs.reports.searchInput).toBeVisible();
    await rs.reports.searchInput.fill(name);
    await expect(rs.reports.emptyState.title).toBeVisible();
  });

  test('ผู้ใช้ Super user เห็นเฉพาะบริษัทที่สังกัดใน Dropdown Company', async ({ openAs }) => {
    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.openAddReport();

    await superUser.reportWizard.company.open();

    await expect(superUser.reportWizard.company.options).toHaveText(['BCP']);
  });
});

test.describe('TS05-TC01 ตรวจสอบชื่อซ้ำ', () => {
  let section: string;

  test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
    section = await rs.addSection(sectionTemplate(['BCP']));
    sectionsToDelete.push(section);
  });

  test('ชื่อซ้ำกับ template ที่ Active แสดง error และไปต่อไม่ได้', async ({
    reportSectionPage: rs,
    reportsToDelete,
  }) => {
    const existing = reportTemplate(['BCP'], [section]);
    reportsToDelete.push(await rs.addReport(existing));
    await rs.openAddReport();

    await rs.reportWizard.fillInformation({ name: existing.name, companies: ['BCP'] });
    await rs.reportWizard.nextButton.click();

    await expect(rs.reportWizard.duplicateNameError).toBeVisible();
    await expect(rs.reportWizard.library).toBeHidden();
  });

  test('ชื่อเดียวกับ template ที่ถูกลบแล้ว ไปต่อได้', async ({ reportSectionPage: rs }) => {
    const deleted = reportTemplate(['BCP'], [section]);
    await rs.addReport(deleted);
    await rs.deleteReport(deleted.name);

    await rs.openReportStep2({ name: deleted.name, companies: ['BCP'] });

    await expect(rs.reportWizard.duplicateNameError).toBeHidden();
    await expect(rs.reportWizard.library).toBeVisible();
  });

  // The sheet's example: "MD& A รายไตรมาส" against "MD&A รายไตรมาส" (exact match, no trimming)
  test('ชื่อที่ต่างแค่ช่องว่าง ไม่ถือว่าซ้ำ', async ({ reportSectionPage: rs, reportsToDelete }) => {
    const existing = reportTemplate(['BCP'], [section], `${uniqueName('Report')} MD&A`);
    reportsToDelete.push(await rs.addReport(existing));

    await rs.openReportStep2({ name: existing.name.replace('MD&A', 'MD& A'), companies: ['BCP'] });

    await expect(rs.reportWizard.library).toBeVisible();
  });
});

test.describe('TS05-TC02 การเลือก Section Template (Step 2)', () => {
  let sections: Record<'bcp' | 'bbgi' | 'both', string>;

  test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
    // Named so A-Z order differs from the order they are added
    const word = uniqueName('Lib').replace(/\s+/g, '');
    sections = {
      bcp: await rs.addSection(sectionTemplate(['BCP'], `${word} Charlie`)),
      bbgi: await rs.addSection(sectionTemplate(['BBGI'], `${word} Alpha`)),
      both: await rs.addSection(sectionTemplate(['BCP', 'BBGI'], `${word} Bravo`)),
    };
    sectionsToDelete.push(...Object.values(sections));
  });

  test('Step 2 แสดง Library และ Selected (0) โดย Step 1 เป็นเครื่องหมายถูก', async ({
    reportSectionPage: rs,
  }) => {
    await rs.openReportStep2({ name: uniqueName('Report'), companies: ['BCP'] });

    await expect(rs.reportWizard.library).toBeVisible();
    await expect(rs.reportWizard.selectedTitle).toHaveText('Selected Section Template (0)');
    await expect(rs.reportWizard.nextButton).toBeDisabled();
    // Verify on the real page: how the done step is marked
    await expect(rs.reportWizard.step('Template Information')).toHaveAttribute('data-state', /complete|done/);
  });

  test('Step 1 เลือก BCP แสดงเฉพาะ section ที่มี BCP เรียง A-Z', async ({ reportSectionPage: rs }) => {
    await rs.openReportStep2({ name: uniqueName('Report'), companies: ['BCP'] });

    await rs.reportWizard.searchLibrary(sections.bcp.replace(/ \w+$/, ''));

    await expect(rs.reportWizard.library.getByRole('checkbox')).toHaveText([sections.both, sections.bcp]);
    await expect(rs.reportWizard.libraryItem(sections.bbgi)).toBeHidden();
  });

  test('Step 1 เลือก BCP และ BBGI แสดง section ที่ตรงกับบริษัทใดบริษัทหนึ่ง', async ({ reportSectionPage: rs }) => {
    await rs.openReportStep2({ name: uniqueName('Report'), companies: ['BCP', 'BBGI'] });

    await rs.reportWizard.searchLibrary(sections.bcp.replace(/ \w+$/, ''));

    await expect(rs.reportWizard.library.getByRole('checkbox')).toHaveCount(3);
  });

  test('ติ๊ก 3 รายการ แสดงฝั่งขวาตามลำดับที่เลือก เอาติ๊กออกแล้วหาย และค้นหาแล้วติ๊กไม่หาย', async ({
    reportSectionPage: rs,
  }) => {
    const wizard = rs.reportWizard;
    const order = [sections.bcp, sections.both, sections.bbgi];
    await rs.openReportStep2({ name: uniqueName('Report'), companies: ['BCP', 'BBGI'] });

    await wizard.pickSections(order);
    await expect(wizard.selectedTitle).toHaveText('Selected Section Template (3)');
    await expect(wizard.selectedItems).toHaveText(order);

    await wizard.libraryItem(sections.both).uncheck();
    await expect(wizard.selectedTitle).toHaveText('Selected Section Template (2)');
    await expect(wizard.selectedItems).toHaveText([sections.bcp, sections.bbgi]);

    await wizard.searchLibrary(sections.bbgi);
    await expect(wizard.libraryItem(sections.bbgi)).toBeChecked();
    await wizard.searchLibrary('');
    await expect(wizard.libraryItem(sections.bcp)).toBeChecked();
  });

  test('ลากสลับลำดับ section ฝั่งขวาได้', async ({ reportSectionPage: rs }) => {
    const wizard = rs.reportWizard;
    await rs.openReportStep2({ name: uniqueName('Report'), companies: ['BCP'] });
    await wizard.pickSections([sections.bcp, sections.both]);

    await wizard.dragHandleOf(sections.both).dragTo(wizard.selectedItems.first());

    await expect(wizard.selectedItems).toHaveText([sections.both, sections.bcp]);
  });

  test('กด Back กลับ Step 1 ข้อมูลเดิมยังอยู่', async ({ reportSectionPage: rs }) => {
    const name = uniqueName('Report');
    await rs.openReportStep2({ name, companies: ['BCP'] });

    await rs.reportWizard.backButton.click();

    await expect(rs.reportWizard.nameInput).toHaveValue(name);
    await expect(rs.reportWizard.company.trigger).toHaveText('BCP');
  });

  test('section ที่ถูกลบไม่แสดงใน Library', async ({ reportSectionPage: rs }) => {
    await rs.deleteSection(sections.bcp);

    await rs.openReportStep2({ name: uniqueName('Report'), companies: ['BCP'] });
    await rs.reportWizard.searchLibrary(sections.bcp);

    await expect(rs.reportWizard.libraryItem(sections.bcp)).toBeHidden();
  });

  todo('รายการ section ยาวเกินกรอบ scroll ได้ทั้ง 2 ฝั่ง (เช็กด้วยตา)');
});

test.describe('TS05-TC04 การบันทึก Report Template', () => {
  let section: string;

  test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
    section = await rs.addSection(sectionTemplate(['BCP']));
    sectionsToDelete.push(section);
  });

  test('Step 3 มีแท็บครบ ชื่อจาก Step 1 และ Header / Footer text มีค่าเริ่มต้น', async ({ reportSectionPage: rs }) => {
    const template = reportTemplate(['BCP'], [section]);

    await rs.openReportStep3(template);

    await expect(rs.reportWizard.reportNameLabel).toContainText(template.name);
    for (const tab of DESIGN_TABS) await expect(rs.reportWizard.tab(tab)).toBeVisible();
    await expect(rs.reportWizard.tab('Cover')).toHaveAttribute('aria-selected', 'true');
    await rs.reportWizard.tab('Header and footer').click();
    await expect(rs.reportWizard.headerTextInput).toHaveValue('{report_title} • {period}');
    await expect(rs.reportWizard.footerTextInput).toHaveValue('{report_title} สำหรับผลการดำเนินงาน {period}');
  });

  test('ลบ Header text ให้ว่าง ปุ่ม Next กดไม่ได้', async ({ reportSectionPage: rs }) => {
    await rs.openReportStep3(reportTemplate(['BCP'], [section]));
    await rs.reportWizard.tab('Header and footer').click();

    await rs.reportWizard.headerTextInput.clear();

    await expect(rs.reportWizard.nextButton).toBeDisabled();
  });

  test('กด Back จาก Step 3 กลับ Step 2 และ section ที่เลือกยังอยู่', async ({ reportSectionPage: rs }) => {
    await rs.openReportStep3(reportTemplate(['BCP'], [section]));

    await rs.reportWizard.backButton.click();

    await expect(rs.reportWizard.selectedItems).toHaveText([section]);
  });

  test('กด Next แสดง modal สรุป และกด Cancel ยังอยู่ Step 3', async ({ reportSectionPage: rs }) => {
    const template = reportTemplate(['BCP'], [section]);
    await rs.openReportStep3(template);

    await rs.reportWizard.nextButton.click();

    const summary = rs.reportWizard.confirm.root;
    await expect(summary).toContainText(template.name);
    await expect(summary).toContainText('BCP');
    await expect(summary).toContainText('1 Sections');
    await expect(summary).toContainText(section);
    await rs.reportWizard.confirm.cancelButton.click();
    await expect(summary).toBeHidden();
    await expect(rs.reportWizard.tab('Cover')).toBeVisible();
  });

  test(
    'กด Confirm บันทึกสำเร็จ เป็นการ์ดแรก และบันทึก Create log',
    { tag: '@smoke' },
    async ({ reportSectionPage: rs, activityLogPage: logs, reportsToDelete }) => {
      const template = reportTemplate(['BCP'], [section]);
      const before = await logs.count(createLogs);
      await rs.openReportStep3(template);
      reportsToDelete.push(template.name);

      await rs.reportWizard.nextButton.click();
      await rs.reportWizard.confirm.confirmButton.click();

      await expect(rs.toast.withTitle(TOAST_REPORT_ADDED)).toBeVisible();
      await expect(rs.reportTemplateTab).toHaveAttribute('aria-selected', 'true');
      await expect(rs.reports.cards.first()).toContainText(template.name);

      await test.step('บันทึก Create log', async () => {
        await expectNewLog(logs, createLogs, before);
      });
    },
  );

  test('บันทึกไม่สำเร็จ (API error) แสดง Something went wrong และไม่บันทึก', async ({
    page,
    reportSectionPage: rs,
  }) => {
    const template = reportTemplate(['BCP'], [section]);
    await rs.openReportStep3(template);
    // Verify on the real page: the create request's URL
    await page.route(/report-templates?/i, (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 500 }) : route.continue(),
    );

    await rs.reportWizard.nextButton.click();
    await rs.reportWizard.confirm.confirmButton.click();

    await expect(rs.toast.withTitle(TOAST_API_ERROR.title)).toBeVisible();
    await page.unrouteAll();
    await rs.gotoReports();
    await rs.reports.searchInput.fill(template.name);
    await expect(rs.reports.emptyState.title).toBeVisible();
  });

  test('ผู้ใช้งานบริษัทอื่น (BCP) ไม่เห็น template ของ BCPG', async ({
    reportSectionPage: rs,
    openAs,
    sectionsToDelete,
    reportsToDelete,
  }) => {
    const bcpgSection = await rs.addSection(sectionTemplate(['BCPG']));
    sectionsToDelete.push(bcpgSection);
    const template = reportTemplate(['BCPG'], [bcpgSection]);
    reportsToDelete.push(await rs.addReport(template));

    const endUser = new ReportSectionPage(await openAs('end-user'));
    await endUser.gotoReports();
    await endUser.reports.searchInput.fill(template.name);

    await expect(endUser.reports.emptyState.title).toBeVisible();
  });

  todo('End user บริษัทเดียวกันเห็น template ใหม่ในหน้าสร้างรายงานของ Workspace (ยังไม่มี page object ของ Workspace)');
  todo('ไม่อัปโหลดภาพปกแล้วบันทึก รายงานใช้ปกว่าง (ต้องสร้างรายงานใน Workspace)');
});
