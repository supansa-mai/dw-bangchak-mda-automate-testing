import { test, expect, todo } from '@fixtures';
import { credentialsFor } from '@config/auth';
import { ENV_NAME } from '@config/environments';
import { expectNewLog } from '@helpers/activity-log';
import { sectionTemplate } from '@helpers/templates';
import { uniqueName } from '@helpers/test-data';
import type { LogQuery } from '@pages/activity-log.page';
import {
  NOT_ON_UAT,
  ReportSectionPage,
  TOAST_SECTION_DELETED,
  TOAST_SECTION_EDITED,
} from '@pages/report-section.page';

test.fixme(ENV_NAME === 'uat', NOT_ON_UAT);

const adminLogs = (activity: 'View' | 'Edit' | 'Delete') =>
  ({ email: credentialsFor('system-admin').email, activity, object: 'Section template' }) satisfies LogQuery;

// Every test edits or deletes a section template of its own
let section: ReturnType<typeof sectionTemplate>;

test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete }) => {
  section = sectionTemplate(['BCP']);
  sectionsToDelete.push(await rs.addSection(section));
  await rs.gotoSections();
  await rs.sections.search(section.name);
});

test.describe('TS03-TC01 ผู้ใช้งานสามารถดูรายละเอียด Section Template', () => {
  test('กดปุ่มดู แสดงรายละเอียดแบบอ่านอย่างเดียว พร้อมปุ่ม Edit และลบ', async ({ page, reportSectionPage: rs }) => {
    const detail = rs.sectionDetail;

    await rs.sections.viewButtonOf(section.name).click();

    await expect(detail.breadcrumb).toContainText('Report & Section');
    await expect(detail.heading).toContainText(section.name);
    await expect(page.getByRole('main')).toContainText('BCP');
    await expect(detail.systemPromptInput).toHaveValue(section.systemPrompt);
    await expect(detail.systemPromptInput).not.toBeEditable();
    await expect(detail.writingGuidanceInput).toHaveValue(section.writingGuidance);
    await expect(detail.writingGuidanceInput).not.toBeEditable();
    await expect(detail.editButton).toBeVisible();
    await expect(detail.deleteButton).toBeVisible();
  });

  test('บันทึก View log เมื่อเปิดรายละเอียด', async ({ reportSectionPage: rs, activityLogPage: logs }) => {
    const before = await logs.count(adminLogs('View'));
    await rs.gotoSections();
    await rs.sections.search(section.name);

    await rs.sections.viewButtonOf(section.name).click();
    await expect(rs.sectionDetail.editButton).toBeVisible();

    await expectNewLog(logs, adminLogs('View'), before);
  });
});

test.describe('TS03-TC02 ผู้ใช้งานสามารถแก้ไข Section Template', () => {
  test('เปิดหน้าแก้ไขจากไอคอนดินสอ แสดงข้อมูลเดิม และปุ่ม Discard / Save', async ({ reportSectionPage: rs }) => {
    const form = rs.editSectionForm;

    await rs.sections.editButtonOf(section.name).click();

    await expect(form.nameInput).toHaveValue(section.name);
    await expect(form.company.trigger).toHaveText('BCP');
    await expect(form.systemPromptInput).toHaveValue(section.systemPrompt);
    await expect(form.writingGuidanceInput).toHaveValue(section.writingGuidance);
    await expect(form.discardButton).toBeVisible();
    await expect(form.submitButton).toBeVisible();
  });

  test('เปิดหน้าแก้ไขจากปุ่ม Edit ในหน้ารายละเอียด', async ({ reportSectionPage: rs }) => {
    await rs.sections.viewButtonOf(section.name).click();

    await rs.sectionDetail.editButton.click();

    await expect(rs.editSectionForm.nameInput).toHaveValue(section.name);
  });

  test(
    'แก้ทุกช่องแล้ว Save บันทึกสำเร็จ และบันทึก Edit log',
    { tag: '@smoke' },
    async ({ reportSectionPage: rs, activityLogPage: logs, sectionsToDelete }) => {
      const renamed = uniqueName('Section');
      sectionsToDelete.push(renamed);
      const before = await logs.count(adminLogs('Edit'));
      await rs.openEditSection(section.name);
      const form = rs.editSectionForm;
      await form.fill({ name: renamed, systemPrompt: 'Edited prompt', writingGuidance: 'Edited guidance' });

      await form.submitButton.click();

      await expect(form.confirm.root).toContainText('This section template will be updated immediately.');
      await form.confirm.confirmButton.click();
      await expect(rs.toast.withTitle(TOAST_SECTION_EDITED)).toBeVisible();
      await rs.sections.search(renamed);
      // Last Updated shows minutes only, so a save in the same minute as the add can't show a change
      await expect(rs.sections.cell(renamed, 'Updated by')).not.toBeEmpty();

      await test.step('บันทึก Edit log', async () => {
        await expectNewLog(logs, adminLogs('Edit'), before);
      });
    },
  );

  test('แก้แล้วกด Discard แสดง modal ยืนยัน Keep Editing อยู่หน้าเดิม Discard ออกโดยไม่บันทึก', async ({
    reportSectionPage: rs,
  }) => {
    const form = rs.editSectionForm;
    await rs.sections.editButtonOf(section.name).click();
    await form.fill({ systemPrompt: 'Not saved' });

    await form.discardButton.click();
    await form.keepEditingButton.click();

    await expect(form.discardDialog.root).toBeHidden();
    await expect(form.systemPromptInput).toHaveValue('Not saved');

    await form.discardButton.click();
    await form.discardDialog.confirmButton.click();

    await rs.openEditSection(section.name);
    await expect(form.systemPromptInput).toHaveValue(section.systemPrompt);
  });

  test('แก้แล้วกดเมนูอื่น แสดง modal Discard Changes?', async ({ reportSectionPage: rs }) => {
    await rs.sections.editButtonOf(section.name).click();
    await rs.editSectionForm.fill({ systemPrompt: 'Not saved' });

    await rs.sidebar.open('Activity Log');

    await expect(rs.editSectionForm.discardDialog.root).toBeVisible();
  });

  test('แก้ชื่อให้ซ้ำกับ section อื่นของบริษัทเดียวกัน แสดง error และไม่บันทึก', async ({
    reportSectionPage: rs,
    sectionsToDelete,
  }) => {
    const other = sectionTemplate(['BCP']);
    sectionsToDelete.push(await rs.addSection(other));
    await rs.openEditSection(section.name);

    await rs.editSectionForm.fill({ name: other.name });
    await rs.editSectionForm.submitAndConfirm();

    await expect(rs.editSectionForm.duplicateNameError).toBeVisible();
  });

  // RR-81: an admin sees every company's section but can't save one into a company that already has the name
  test('System Admin เพิ่มบริษัทที่มีชื่อนี้อยู่แล้ว แสดง error และไม่บันทึก', async ({
    reportSectionPage: rs,
    sectionsToDelete,
  }) => {
    sectionsToDelete.push(await rs.addSection({ ...sectionTemplate(['BCPG']), name: section.name }));
    await rs.openEditSection(section.name);

    await rs.editSectionForm.company.select(['BCPG']);
    await rs.editSectionForm.submitAndConfirm();

    await expect(rs.editSectionForm.duplicateNameError).toBeVisible();
  });

  test('ลบค่าช่องที่บังคับ หรือเอา Company ออกจนหมด ปุ่ม Save กดไม่ได้', async ({ reportSectionPage: rs }) => {
    const form = rs.editSectionForm;
    await rs.sections.editButtonOf(section.name).click();

    for (const input of [form.nameInput, form.systemPromptInput, form.writingGuidanceInput]) {
      await input.clear();
      await expect(form.submitButton).toBeDisabled();
      await form.discardButton.click();
      await form.discardDialog.confirmButton.click();
      await rs.openEditSection(section.name);
    }

    await form.company.deselect(['BCP']);
    await expect(form.submitButton).toBeDisabled();
  });

  // RR-81 ข้อ 4: only new report templates are affected; existing ones keep the section
  test('เอา Company ออกแล้ว ผู้ใช้งานบริษัทนั้นไม่เห็น section', async ({ reportSectionPage: rs, openAs }) => {
    await rs.editSection(section.name, { companies: ['BCPG'] });
    await rs.openEditSection(section.name);
    await rs.editSectionForm.company.deselect(['BCP']);
    await rs.editSectionForm.submitAndConfirm();
    await expect(rs.toast.withTitle(TOAST_SECTION_EDITED).last()).toBeVisible();

    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.gotoSections();
    await superUser.sections.searchInput.fill(section.name);

    await expect(superUser.sections.emptyState.title).toBeVisible();
  });

  todo('report template ที่ใช้ section นี้แสดงชื่อ/ข้อมูลใหม่ (ทำพร้อมเคส Report Template)');
  todo('รายงานที่ generate ไปแล้วไม่เปลี่ยนตาม section ที่แก้ (RR-40, ต้องสร้างรายงานใน Workspace)');
});

test.describe('TS03-TC04 ผู้ใช้งานสามารถลบ Section Template', () => {
  test('กดลบในหน้ารายการ แสดง modal ยืนยัน และ Cancel ไม่ลบ', async ({ reportSectionPage: rs }) => {
    await rs.sections.deleteButtonOf(section.name).click();

    await expect(rs.deleteSectionDialog.root).toBeVisible();
    await rs.deleteSectionDialog.cancelButton.click();

    await expect(rs.deleteSectionDialog.root).toBeHidden();
    await expect(rs.sections.row(section.name)).toBeVisible();
  });

  test(
    'กด Delete ลบสำเร็จ ไม่แสดงในรายการ และบันทึก Delete log',
    { tag: '@smoke' },
    async ({ reportSectionPage: rs, activityLogPage: logs }) => {
      const before = await logs.count(adminLogs('Delete'));
      await rs.gotoSections();
      await rs.sections.search(section.name);

      await rs.sections.deleteButtonOf(section.name).click();
      await rs.deleteSectionDialog.confirmButton.click();

      await expect(rs.toast.withTitle(TOAST_SECTION_DELETED)).toBeVisible();
      await expect(rs.sections.row(section.name)).toBeHidden();

      await test.step('บันทึก Delete log', async () => {
        await expectNewLog(logs, adminLogs('Delete'), before);
      });
    },
  );

  test('กดลบในหน้ารายละเอียด ลบสำเร็จ', async ({ reportSectionPage: rs }) => {
    await rs.sections.viewButtonOf(section.name).click();

    await rs.sectionDetail.deleteButton.click();
    await rs.deleteSectionDialog.confirmButton.click();

    await expect(rs.toast.withTitle(TOAST_SECTION_DELETED)).toBeVisible();
    await rs.gotoSections();
    await rs.sections.searchInput.fill(section.name);
    await expect(rs.sections.emptyState.title).toBeVisible();
  });

  // The sheet's modal text is the datasource one (RR-73); the right wording isn't settled, so only the title is checked
  todo('ข้อความใน modal ลบ section template (RR-73 ยังไม่ได้ข้อสรุป)');
  todo(
    'Report template ที่ใช้ section ที่ลบ แสดงคำเตือน และ Section Template Library ไม่แสดง (ทำพร้อมเคส Report Template)',
  );
  todo('ผู้ใช้งาน A อยู่ Step 2 ค้างไว้ระหว่างที่ B ลบ section แล้วยังบันทึก report template ได้ (RR-32)');
  todo('รายงานที่สร้างก่อนลบ section ยังมีเนื้อหาครบ (RR-32, ต้องสร้างรายงานใน Workspace)');
});
