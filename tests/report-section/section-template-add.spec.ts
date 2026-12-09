import { test, expect, todo } from '@fixtures';
import { SUPER_USER_COMPANIES, credentialsFor } from '@config/auth';
import { ENV_NAME } from '@config/environments';
import { expectNewLog } from '@helpers/activity-log';
import { sectionTemplate } from '@helpers/templates';
import type { LogQuery } from '@pages/activity-log.page';
import { TOAST_API_ERROR } from '@pages/components/toast.component';
import { NOT_ON_UAT, ReportSectionPage, TOAST_SECTION_ADDED } from '@pages/report-section.page';

test.fixme(ENV_NAME === 'uat', NOT_ON_UAT);

const createLogs = (role: 'system-admin' | 'super-user' = 'system-admin') =>
  ({ email: credentialsFor(role).email, activity: 'Create', object: 'Section template' }) satisfies LogQuery;

test.describe('TS02-TC01 System Admin สามารถเห็นหน้า Add New Section Template', () => {
  test.beforeEach(async ({ reportSectionPage: rs }) => {
    await rs.openAddSection();
  });

  test('หน้าเพิ่มมีฟิลด์ครบ และปุ่ม Add กดไม่ได้ตอนเริ่ม', async ({ reportSectionPage: rs }) => {
    const form = rs.addSectionForm;

    await expect(form.heading).toHaveText('Add New Section Template');
    await expect(form.backButton).toBeVisible();
    await expect(form.nameInput).toHaveAttribute('placeholder', 'e.g. Executive Summary');
    await expect(form.company.trigger).toHaveText('Select Company');
    await expect(form.systemPromptInput).toBeVisible();
    await expect(form.writingGuidanceInput).toBeVisible();
    await expect(form.cancelButton).toBeVisible();
    await expect(form.submitButton).toBeDisabled();
  });

  test('กรอกไม่ครบทุกช่องที่บังคับ ปุ่ม Add กดไม่ได้ กรอกครบแล้วกดได้', async ({ reportSectionPage: rs }) => {
    const form = rs.addSectionForm;
    const { name, companies, systemPrompt, writingGuidance } = sectionTemplate(['BCP']);

    await form.fill({ name, systemPrompt, writingGuidance });
    await expect(form.submitButton).toBeDisabled();

    await form.fill({ companies });
    await expect(form.submitButton).toBeEnabled();
  });

  test('Dropdown Company มีทุกบริษัท ค้นหาได้ และเลือกหลายบริษัทแสดงคั่นด้วยคอมม่า', async ({ reportSectionPage: rs }) => {
    const { company } = rs.addSectionForm;

    await company.open();
    await expect(company.options).toContainText(['BBGI', 'BCP', 'BCPG']);
    await company.search('BCPG');
    await expect(company.options).toHaveText(['BCPG']);
    await company.close();

    await company.select(['BCP', 'BCPG']);

    await expect(company.trigger).toHaveText(/^(BCP, BCPG|BCPG, BCP)$/);
  });

  test('System Prompt / Writing Guidance หลายบรรทัด เก็บข้อความครบ', async ({ reportSectionPage: rs }) => {
    const lines = Array.from({ length: 30 }, (_, i) => `บรรทัดที่ ${i + 1}: Analyze YoY and QoQ drivers.`).join(
      '\n',
    );

    await rs.addSectionForm.fill({ systemPrompt: lines, writingGuidance: lines });

    await expect(rs.addSectionForm.systemPromptInput).toHaveValue(lines);
    await expect(rs.addSectionForm.writingGuidanceInput).toHaveValue(lines);
  });

  test('คลิก Cancel กลับหน้ารายการโดยไม่สร้างข้อมูล', async ({ reportSectionPage: rs }) => {
    const { name } = sectionTemplate(['BCP']);
    await rs.addSectionForm.fill({ name });

    await rs.addSectionForm.cancelButton.click();

    await expect(rs.sections.searchInput).toBeVisible();
    await rs.sections.searchInput.fill(name);
    await expect(rs.sections.emptyState.title).toBeVisible();
  });

  test('บันทึกไม่สำเร็จ (API error) แสดง error กลางของระบบ และไม่บันทึก', async ({
    page,
    reportSectionPage: rs,
  }) => {
    const section = sectionTemplate(['BCP']);
    await rs.addSectionForm.fill(section);
    // Verify on the real page: the create request's URL
    await page.route(/section-templates?/i, (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 500 }) : route.continue(),
    );

    await rs.addSectionForm.submitAndConfirm();

    await expect(rs.toast.withTitle(TOAST_API_ERROR.title)).toBeVisible();
    await page.unrouteAll();
    await rs.gotoSections();
    await rs.sections.searchInput.fill(section.name);
    await expect(rs.sections.emptyState.title).toBeVisible();
  });
});

test.describe('TS02-TC01 บันทึก Section Template ใหม่', () => {
  test(
    'กด Add แล้วยืนยัน บันทึกสำเร็จ อยู่บนสุดของรายการ และบันทึก Create log',
    { tag: '@smoke' },
    async ({ reportSectionPage: rs, activityLogPage: logs, sectionsToDelete }) => {
      const section = sectionTemplate(['BCP', 'BCPG']);
      const before = await logs.count(createLogs());
      await rs.openAddSection();
      await rs.addSectionForm.fill(section);
      sectionsToDelete.push(section.name);

      await rs.addSectionForm.submitButton.click();

      await expect(rs.addSectionForm.confirm.root).toContainText(
        'This new section template will be available for use in Report Templates immediately.',
      );
      await rs.addSectionForm.confirm.confirmButton.click();
      await expect(rs.toast.withTitle(TOAST_SECTION_ADDED)).toBeVisible();
      await expect(rs.sections.rows.first()).toContainText(section.name);
      await expect(rs.sections.cell(section.name, 'Company')).toHaveText(/^(BCP, BCPG|BCPG, BCP)$/);
      await expect(rs.sections.cell(section.name, 'Updated by')).not.toBeEmpty();

      await test.step('บันทึก Create log', async () => {
        await expectNewLog(logs, createLogs(), before);
      });
    },
  );

  test('กด Cancel ใน modal ยืนยัน ยังอยู่หน้าเพิ่มและข้อมูลไม่หาย', async ({ reportSectionPage: rs }) => {
    const section = sectionTemplate(['BCP']);
    await rs.openAddSection();
    await rs.addSectionForm.fill(section);

    await rs.addSectionForm.submitButton.click();
    await rs.addSectionForm.confirm.cancelButton.click();

    await expect(rs.addSectionForm.confirm.root).toBeHidden();
    await expect(rs.addSectionForm.nameInput).toHaveValue(section.name);
    await expect(rs.addSectionForm.systemPromptInput).toHaveValue(section.systemPrompt);
  });

  // The Section Template Library is Step 2 of Add New Report Template, written with the Report Template cases
  todo('section ใหม่อยู่ใน Section Template Library ตอนสร้าง report template ของบริษัทที่กำหนด');
});

test.describe('TS02-TC01 ตรวจสอบชื่อซ้ำ (เช็คเฉพาะภายในบริษัท)', () => {
  test('ชื่อซ้ำกับ section ของบริษัทเดียวกัน แสดง error และไม่บันทึก', async ({
    reportSectionPage: rs,
    sectionsToDelete,
  }) => {
    const existing = sectionTemplate(['BCP']);
    sectionsToDelete.push(await rs.addSection(existing));
    await rs.openAddSection();
    await rs.addSectionForm.fill({ ...sectionTemplate(['BCP']), name: existing.name });

    await rs.addSectionForm.submitAndConfirm();

    await expect(rs.addSectionForm.duplicateNameError).toBeVisible();
    await rs.gotoSections();
    await rs.sections.search(existing.name);
    await expect(rs.sections.rows).toHaveCount(1);
  });

  test('ชื่อเดียวกับ section ของบริษัทอื่น บันทึกได้ และแสดง 2 รายการ', async ({
    reportSectionPage: rs,
    sectionsToDelete,
  }) => {
    const existing = sectionTemplate(['BCPG']);
    sectionsToDelete.push(await rs.addSection(existing));

    await rs.addSection({ ...sectionTemplate(['BCP']), name: existing.name });

    // Both are named the same; the clean-up deletes whichever it finds first, once per name pushed
    sectionsToDelete.push(existing.name);
    await rs.gotoSections();
    await rs.sections.search(existing.name);
    await expect(rs.sections.rows).toHaveCount(2);
    await expect.poll(async () => (await rs.sections.columnTexts('Company')).sort()).toEqual(['BCP', 'BCPG']);
  });

  // RR-81 assumption: a name taken in any one of the picked companies counts as taken
  test('เลือกหลายบริษัท โดยมีบริษัทหนึ่งที่มีชื่อนี้แล้ว แสดง error และไม่บันทึก', async ({
    reportSectionPage: rs,
    sectionsToDelete,
  }) => {
    const existing = sectionTemplate(['BCPG']);
    sectionsToDelete.push(await rs.addSection(existing));
    await rs.openAddSection();
    await rs.addSectionForm.fill({ ...sectionTemplate(['BCP', 'BCPG']), name: existing.name });

    await rs.addSectionForm.submitAndConfirm();

    await expect(rs.addSectionForm.duplicateNameError).toBeVisible();
  });
});

test.describe('TS02-TC04 Super User / End User สามารถเพิ่ม Section Template', () => {
  test('Super user เลือก Company ได้เฉพาะบริษัทที่สังกัด และเพิ่มได้', async ({
    openAs,
    activityLogPage: logs,
    sectionsToDelete,
  }) => {
    const before = await logs.count(createLogs('super-user'));
    const superUser = new ReportSectionPage(await openAs('super-user'));
    const section = sectionTemplate(SUPER_USER_COMPANIES);
    await superUser.openAddSection();

    await superUser.addSectionForm.company.open();
    await expect(superUser.addSectionForm.company.options).toHaveText(SUPER_USER_COMPANIES);
    await superUser.addSectionForm.company.close();
    sectionsToDelete.push(await superUser.addSection(section));

    await superUser.sections.search(section.name);
    await expect(superUser.sections.row(section.name)).toBeVisible();
    await expectNewLog(logs, createLogs('super-user'), before);
  });

  // UAT's End user is in BCP, the same company as the Super user
  test('End user เลือก Company ได้เฉพาะบริษัทที่สังกัด และเพิ่มได้', async ({ openAs, sectionsToDelete }) => {
    const endUser = new ReportSectionPage(await openAs('end-user'));
    const section = sectionTemplate(['BCP']);
    await endUser.openAddSection();

    await endUser.addSectionForm.company.open();
    await expect(endUser.addSectionForm.company.options).toHaveText(['BCP']);
    await endUser.addSectionForm.company.close();
    sectionsToDelete.push(await endUser.addSection(section));

    await endUser.sections.search(section.name);
    await expect(endUser.sections.row(section.name)).toBeVisible();
  });

  test('section ของบริษัทอื่น (BCPG) ไม่แสดงให้ผู้ใช้ BCP', async ({
    reportSectionPage: rs,
    openAs,
    sectionsToDelete,
  }) => {
    const section = sectionTemplate(['BCPG']);
    sectionsToDelete.push(await rs.addSection(section));

    const endUser = new ReportSectionPage(await openAs('end-user'));
    await endUser.gotoSections();
    await endUser.sections.searchInput.fill(section.name);

    await expect(endUser.sections.emptyState.title).toBeVisible();
  });

  todo(
    'section ของบริษัทอื่นไม่อยู่ใน Section Template Library ตอนสร้าง report template (ทำพร้อมเคส Report Template)',
  );
});
