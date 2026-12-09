import { test, expect, todo } from '@fixtures';
import { credentialsFor } from '@config/auth';
import { ENV_NAME } from '@config/environments';
import { expectNewLog } from '@helpers/activity-log';
import { reportTemplate, sectionTemplate } from '@helpers/templates';
import { uniqueName } from '@helpers/test-data';
import type { LogQuery } from '@pages/activity-log.page';
import { NOT_ON_UAT, ReportSectionPage } from '@pages/report-section.page';
import {
  DELETE_REPORT_MESSAGE,
  DESIGN_TABS,
  TOAST_REPORT_DELETED,
  TOAST_REPORT_EDITED,
  TOAST_SECTIONS_UPDATED,
} from '@pages/report-template.components';

test.fixme(ENV_NAME === 'uat', NOT_ON_UAT);

const adminLogs = (activity: 'View' | 'Edit' | 'Delete') =>
  ({ email: credentialsFor('system-admin').email, activity, object: 'Report template' }) satisfies LogQuery;

// Every test works on a report template of its own, with one section (BCP)
let section: string;
let template: ReturnType<typeof reportTemplate>;

test.beforeEach(async ({ reportSectionPage: rs, sectionsToDelete, reportsToDelete }) => {
  section = await rs.addSection(sectionTemplate(['BCP']));
  sectionsToDelete.push(section);
  template = reportTemplate(['BCP'], [section]);
  reportsToDelete.push(await rs.addReport(template));
});

test.describe('TS07-TC01 ผู้ใช้งานสามารถดูรายละเอียด Report Template', () => {
  test('คลิกการ์ด แสดงชื่อ Company ปุ่มลบและ Edit และแท็บทั้ง 5 แบบอ่านอย่างเดียว', async ({
    page,
    reportSectionPage: rs,
  }) => {
    const detail = rs.reportDetail;

    await rs.openReportDetail(template.name);

    await expect(detail.heading).toHaveText(template.name);
    await expect(detail.backButton).toBeVisible();
    await expect(page.getByRole('main')).toContainText('BCP');
    await expect(detail.deleteButton).toBeVisible();
    for (const tab of DESIGN_TABS) {
      await detail.tab(tab).click();
      await expect(
        page.getByRole('main').getByRole('textbox').and(page.locator(':enabled:not([readonly])')),
      ).toHaveCount(0);
    }
  });

  test('บันทึก View log เมื่อเปิดรายละเอียด', async ({ reportSectionPage: rs, activityLogPage: logs }) => {
    const before = await logs.count(adminLogs('View'));

    await rs.openReportDetail(template.name);

    await expectNewLog(logs, adminLogs('View'), before);
  });

  test('section ที่ถูกลบ แสดง Unavailable Section Templates ที่แท็บ Contents', async ({
    reportSectionPage: rs,
  }) => {
    await rs.deleteSection(section);

    await rs.openReportDetail(template.name);
    await rs.reportDetail.tab('Contents').click();

    await expect(rs.reportDetail.unavailableSections).toBeVisible();
    await expect(rs.reportDetail.updateSectionsButton).toBeVisible();
  });
});

test.describe('TS07-TC02 ผู้ใช้งานสามารถแก้ไข Report Template', () => {
  test('เปิดหน้าแก้ไขจากปุ่ม Edit และจาก meatball แสดงค่าเดิมพร้อมปุ่ม Discard / Save', async ({
    reportSectionPage: rs,
  }) => {
    const detail = rs.reportDetail;

    await rs.openEditReport(template.name);
    await expect(detail.nameInput).toHaveValue(template.name);
    await expect(detail.company.trigger).toHaveText('BCP');
    await expect(detail.discardButton).toBeVisible();

    await rs.openReportMenu(template.name, 'Edit');
    await expect(detail.nameInput).toHaveValue(template.name);
    await expect(detail.saveButton).toBeVisible();
  });

  test(
    'แก้ชื่อแล้ว Save แสดง modal สรุป บันทึกสำเร็จ และบันทึก Edit log',
    { tag: '@smoke' },
    async ({ reportSectionPage: rs, activityLogPage: logs, reportsToDelete }) => {
      const renamed = uniqueName('Report');
      reportsToDelete.push(renamed);
      const before = await logs.count(adminLogs('Edit'));
      await rs.openEditReport(template.name);
      await rs.reportDetail.nameInput.fill(renamed);

      await rs.reportDetail.saveButton.click();

      await expect(rs.reportDetail.confirm.root).toContainText(renamed);
      await expect(rs.reportDetail.confirm.root).toContainText('1 Sections');
      await rs.reportDetail.confirm.confirmButton.click();
      await expect(rs.toast.withTitle(TOAST_REPORT_EDITED)).toBeVisible();
      await rs.reports.search(renamed);
      await expect(rs.reports.card(renamed)).toBeVisible();

      await test.step('บันทึก Edit log', async () => {
        await expectNewLog(logs, adminLogs('Edit'), before);
      });
    },
  );

  test('กด Cancel ใน modal ยังอยู่หน้าแก้ไขและค่าที่แก้ไม่หาย', async ({ reportSectionPage: rs }) => {
    const renamed = uniqueName('Report');
    await rs.openEditReport(template.name);
    await rs.reportDetail.nameInput.fill(renamed);

    await rs.reportDetail.saveButton.click();
    await rs.reportDetail.confirm.cancelButton.click();

    await expect(rs.reportDetail.confirm.root).toBeHidden();
    await expect(rs.reportDetail.nameInput).toHaveValue(renamed);
  });

  test('แก้แล้วกด Discard: Keep Editing อยู่หน้าเดิม Discard ออกโดยไม่บันทึก', async ({ reportSectionPage: rs }) => {
    const detail = rs.reportDetail;
    await rs.openEditReport(template.name);
    await detail.nameInput.fill(uniqueName('Report'));

    await detail.discardButton.click();
    await expect(detail.discardDialog.root).toContainText(
      "If you leave now, the information you've entered will be lost.",
    );
    await detail.keepEditingButton.click();
    await expect(detail.saveButton).toBeVisible();

    await detail.discardButton.click();
    await detail.discardDialog.confirmButton.click();
    await rs.gotoReports();
    await rs.reports.search(template.name);
    await expect(rs.reports.card(template.name)).toBeVisible();
  });

  test('แก้แล้วกดเมนูอื่น แสดง modal Discard Changes?', async ({ reportSectionPage: rs }) => {
    await rs.openEditReport(template.name);
    await rs.reportDetail.nameInput.fill(uniqueName('Report'));

    await rs.sidebar.open('Activity Log');

    await expect(rs.reportDetail.discardDialog.root).toBeVisible();
  });

  test('แก้ชื่อให้ซ้ำกับ template Active อื่น แสดง error และไม่บันทึก', async ({
    reportSectionPage: rs,
    reportsToDelete,
  }) => {
    const other = await rs.addReport(reportTemplate(['BCP'], [section]));
    reportsToDelete.push(other);
    await rs.openEditReport(template.name);

    await rs.reportDetail.nameInput.fill(other);
    await rs.reportDetail.saveAndConfirm();

    await expect(rs.reportDetail.duplicateNameError).toBeVisible();
  });

  test('ผู้ใช้งานอื่นเพิ่ม Company แล้วบันทึกได้ และ template ไปแสดงที่ผู้ใช้งานบริษัทใหม่', async ({
    reportSectionPage: rs,
    openAs,
    sectionsToDelete,
    reportsToDelete,
  }) => {
    const bcpgSection = await rs.addSection(sectionTemplate(['BCPG']));
    sectionsToDelete.push(bcpgSection);
    const bcpgTemplate = reportTemplate(['BCPG'], [bcpgSection]);
    reportsToDelete.push(await rs.addReport(bcpgTemplate));
    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.gotoReports();
    await superUser.reports.searchInput.fill(bcpgTemplate.name);
    await expect(superUser.reports.emptyState.title).toBeVisible();

    // A System Admin is the "other user" here: the Super user can't see a BCPG template to edit it
    await rs.editReport(bcpgTemplate.name, { companies: ['BCP'] });

    await superUser.gotoReports();
    await superUser.reports.search(bcpgTemplate.name);
    await expect(superUser.reports.card(bcpgTemplate.name)).toBeVisible();
  });

  test('เอา Company ออก ผู้ใช้งานบริษัทนั้นไม่เห็น template', async ({ reportSectionPage: rs, openAs }) => {
    await rs.editReport(template.name, { companies: ['BCPG'] });
    await rs.openEditReport(template.name);
    await rs.reportDetail.company.deselect(['BCP']);
    await rs.reportDetail.saveAndConfirm();
    await expect(rs.toast.withTitle(TOAST_REPORT_EDITED).last()).toBeVisible();

    const superUser = new ReportSectionPage(await openAs('super-user'));
    await superUser.gotoReports();
    await superUser.reports.searchInput.fill(template.name);

    await expect(superUser.reports.emptyState.title).toBeVisible();
  });

  test.describe('section ที่ใช้อยู่ถูกลบ', () => {
    test.beforeEach(async ({ reportSectionPage: rs }) => {
      await rs.deleteSection(section);
    });

    test('กด Update เอา section ที่ถูกลบออก และแสดง toast สำเร็จ', async ({ reportSectionPage: rs }) => {
      await rs.openEditReport(template.name);
      await rs.reportDetail.tab('Contents').click();
      await expect(rs.reportDetail.unavailableSections).toBeVisible();

      await rs.reportDetail.updateSectionsButton.click();

      await expect(rs.toast.withTitle(TOAST_SECTIONS_UPDATED)).toBeVisible();
      await expect(rs.reportDetail.unavailableSections).toBeHidden();
    });

    // The sheet's actual result for this row is still "???" (BRD AC-0419)
    test('บันทึกโดยยังไม่เอา section ที่ถูกลบออก แสดง error และไม่บันทึก', async ({ reportSectionPage: rs }) => {
      await rs.openEditReport(template.name);
      await rs.reportDetail.nameInput.fill(uniqueName('Report'));

      await rs.reportDetail.saveAndConfirm();

      await expect(
        rs.toast.withTitle('Deleted section template found, please remove and try again'),
      ).toBeVisible();
    });
  });

  todo('รายงานที่สร้างจาก template เดิมไม่เปลี่ยนตามที่แก้ (RR-40, ต้องสร้างรายงานใน Workspace)');
  todo('ไม่อัปเดต section ที่ถูกลบ ยัง Generate Report ได้ (ต้องสร้างรายงานใน Workspace)');
});

test.describe('TS08-TC01 ผู้ใช้งานสามารถลบ Report Template จากหน้ารายการ', () => {
  test('กด meatball > Delete แสดง modal และ Cancel ไม่ลบ', async ({ reportSectionPage: rs }) => {
    await rs.openReportMenu(template.name, 'Delete');

    await expect(rs.deleteReportDialog.root).toContainText(DELETE_REPORT_MESSAGE);
    await rs.deleteReportDialog.cancelButton.click();

    await expect(rs.deleteReportDialog.root).toBeHidden();
    await expect(rs.reports.card(template.name)).toBeVisible();
  });

  test(
    'กด Delete ลบสำเร็จ ไม่แสดงในรายการ และบันทึก Delete log',
    { tag: '@smoke' },
    async ({ reportSectionPage: rs, activityLogPage: logs }) => {
      const before = await logs.count(adminLogs('Delete'));
      await rs.openReportMenu(template.name, 'Delete');

      await rs.deleteReportDialog.confirmButton.click();

      await expect(rs.toast.withTitle(TOAST_REPORT_DELETED)).toBeVisible();
      await expect(rs.reports.card(template.name)).toBeHidden();

      await test.step('บันทึก Delete log', async () => {
        await expectNewLog(logs, adminLogs('Delete'), before);
      });
    },
  );

  todo('รายงานที่สร้างจาก template ที่ลบยังเปิดและแก้ไขได้ (ต้องสร้างรายงานใน Workspace)');
  todo('หน้าสร้างรายงานไม่แสดง template ที่ลบ (ยังไม่มี page object ของ Workspace)');
});

test.describe('TS08-TC02 ผู้ใช้งานสามารถลบ Report Template จากหน้ารายละเอียด', () => {
  test('กดปุ่มลบ แสดง modal เดียวกัน ลบแล้วกลับหน้ารายการ', async ({ reportSectionPage: rs }) => {
    await rs.openReportDetail(template.name);

    await rs.reportDetail.deleteButton.click();
    await expect(rs.deleteReportDialog.root).toContainText(DELETE_REPORT_MESSAGE);
    await rs.deleteReportDialog.confirmButton.click();

    await expect(rs.toast.withTitle(TOAST_REPORT_DELETED)).toBeVisible();
    await expect(rs.reports.searchInput).toBeVisible();
    await rs.reports.searchInput.fill(template.name);
    await expect(rs.reports.emptyState.title).toBeVisible();
  });
});
