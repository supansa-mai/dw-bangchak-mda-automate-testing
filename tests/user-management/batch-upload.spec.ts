import { test, expect } from '@fixtures';
import { credentialsFor } from '@config/auth';
import { testUsers } from '@config/test-users';
import { csvFile, parseCsv, readDownload } from '@helpers/csv';
import { randomLetters } from '@helpers/test-data';
import { expectNewLog } from '@helpers/activity-log';
import { APPROVED_DEFAULT, resetTestUsers } from '@helpers/test-users';
import type { LogQuery } from '@pages/activity-log.page';
import { UserManagementPage } from '@pages/user-management.page';

// The downloaded template's header: lower case, role before company (the sheet has Email, Company, Role)
const HEADER = ['email', 'role', 'company'];
/** A data row in the template's column order, written as email, company, role like the sheet */
const row = (email: string, company: string, role: string) => [email, role, company];
// File name on UAT (the sheet has MDA_USER_ROLE_UPDATE_TEMPLATE.csv)
const TEMPLATE_FILE = 'MDA_UPDATE_USER_UPDATE_TEMPLATE.csv';
const MAX_SIZE = 25 * 1024 * 1024; // 25 MB counted as 1024 × 1024 bytes (agreed 25 Nov; dev not confirmed yet)
// Error texts follow Figma (agreed over Jira); these are still the sheet's, not yet checked against Figma
const INVALID_FORMAT = 'Invalid file format. Only CSV files are accepted.';
const NO_DATA = 'No data found. The file must contain at least 1 row.';
const INVALID_SIZE = 'Invalid file size. File size should be smaller than 25 MB.';
const IMPORT_FAILED = {
  title: 'Import failed',
  message: 'Some emails were not found in the system. No user was changed.',
};

/** An existing user; files that are only checked (never confirmed) can name anyone */
const existingEmail = () => credentialsFor('end-user').email;
const unknownEmail = () => `auto.${randomLetters(8).toLowerCase()}@example.com`;

/** A CSV of `size` bytes: one valid row padded with blank lines */
function csvOfSize(size: number) {
  const file = csvFile('users.csv', [HEADER, row(existingEmail(), 'BCP', 'End User')]);
  return { ...file, buffer: Buffer.concat([file.buffer, Buffer.alloc(size - file.buffer.length, '\n')]) };
}

test.beforeEach(async ({ userManagementPage: users }) => {
  await users.goto();
  await users.uploadBatchButton.click();
});

test.describe('TS05-TC01 System Admin สามารถ Upload to Edit Batch ผู้ใช้งานได้', () => {
  test('เปิด modal Upload to Edit Batch เห็นส่วนประกอบครบ', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;

    await expect(dialog.root).toBeVisible();
    await expect(dialog.root).toContainText('CSV (MAX. 25 MB)');
    await expect(dialog.browseButton).toBeVisible();
    await expect(dialog.downloadTemplateButton).toBeVisible();
    await expect(dialog.cancelButton).toBeVisible();
    await expect(dialog.uploadButton).toBeDisabled();
  });

  test('Download Template ได้ไฟล์ CSV คอลัมน์ email, role, company', async ({ userManagementPage: users }) => {
    const download = await users.batchDialog.downloadTemplate();

    expect(download.suggestedFilename()).toBe(TEMPLATE_FILE);
    expect(parseCsv(await readDownload(download)).header).toEqual(HEADER);
  });

  test('บันทึก Export log ตอนดาวน์โหลด template', async ({
    userManagementPage: users,
    activityLogPage: logs,
  }) => {
    const query = {
      email: credentialsFor('system-admin').email,
      activity: 'Export',
      object: 'Template',
    } satisfies LogQuery;
    const before = await logs.count(query);
    await users.goto();
    await users.uploadBatchButton.click();

    await users.batchDialog.downloadTemplate();

    await expectNewLog(logs, query, before);
  });
});

test.describe('TS05-TC02 การแก้ไขผู้ใช้งานแบบกลุ่มสำเร็จ - ข้อมูลถูกต้องทุกแถว', () => {
  test('ไฟล์ถูกต้อง กด Upload แสดงสรุปจำนวนต่อ Role และกด Cancel ไม่บันทึก', async ({
    userManagementPage: users,
  }) => {
    const dialog = users.batchDialog;
    await dialog.choose(csvFile('users.csv', [HEADER, row(existingEmail(), 'BCP', 'End User')]));
    await expect(dialog.validFileIcon).toBeVisible();

    await dialog.uploadButton.click();

    await expect(dialog.confirm.root).toBeVisible();
    await expect(dialog.summaryCount('End User')).toHaveText('1');
    await expect(dialog.summaryCount('Total')).toHaveText('1');
    await dialog.confirm.cancelButton.click();
    await expect(dialog.confirm.root).toBeHidden();
    await expect(dialog.root).toBeVisible();
  });

  // The confirmed files only name the shared test users, which afterEach puts back. A System Admin row would approve
  // its user for good, so that row is tested by hand
  test.describe('Confirm แล้วบันทึก', () => {
    test.afterEach(async ({ openAs }) => {
      await resetTestUsers(openAs);
    });

    test('ผู้ใช้ Unassigned เป็น Pending ผู้ใช้ Approved บันทึกทันที และบันทึก log 1 รายการต่อไฟล์', async ({
      userManagementPage: users,
      activityLogPage: logs,
    }) => {
      const [first, second] = testUsers.unassigned;
      const edits = {
        email: credentialsFor('system-admin').email,
        activity: 'Edit',
        object: 'User',
      } as const;
      const before = await logs.count(edits);
      await users.goto(); // count() left the page beforeEach opened the dialog on
      await users.uploadBatchButton.click();
      const dialog = users.batchDialog;
      await dialog.choose(
        csvFile('users.csv', [
          HEADER,
          row(first, 'BCP', 'End User'),
          row(second, 'BCP,BCPG,BBGI', 'Super User'),
          row(testUsers.approved, 'BCP,BCPG', 'Uploader'),
        ]),
      );
      await expect(dialog.validFileIcon).toBeVisible();

      await dialog.uploadButton.click();
      for (const [role, count] of [
        ['End User', '1'],
        ['Super User', '1'],
        ['Uploader', '1'],
        ['Total', '3'],
      ] as const) {
        await expect(dialog.summaryCount(role)).toHaveText(count);
      }
      await dialog.confirm.confirmButton.click();

      await expect(dialog.root).toBeHidden();
      for (const [email, role, status] of [
        [first, 'End User', 'Pending'],
        [second, 'Super User', 'Pending'],
        [testUsers.approved, 'Uploader', 'Approved'],
      ] as const) {
        await users.search(email);
        await expect(users.cell(email, 'Role')).toHaveText(role);
        await expect(users.cell(email, 'Status')).toHaveText(status);
      }
      // In the order they were saved, not sorted
      await expect(users.cell(testUsers.approved, 'Company')).toHaveText(/^(BCP, BCPG|BCPG, BCP)$/);

      await test.step('บันทึก Edit log', async () => {
        await expectNewLog(logs, edits, before);
      });
    });

    test('ผู้ใช้ Pending ถูกแทนด้วยค่าใหม่และยังเป็น Pending', async ({ userManagementPage: users }) => {
      const [email] = testUsers.unassigned;
      await users.batchDialog.cancelButton.click(); // beforeEach opened it; the user is made Pending first
      await users.editUser(email, { role: 'End User', companies: ['BCP'] });
      await expect(users.cell(email, 'Status')).toHaveText('Pending');
      await users.uploadBatchButton.click();

      await users.batchDialog.choose(csvFile('users.csv', [HEADER, row(email, 'BCP,BCPG', 'Super User')]));
      await users.batchDialog.uploadButton.click();
      await users.batchDialog.confirm.confirmButton.click();

      await users.search(email);
      await expect(users.cell(email, 'Role')).toHaveText('Super User');
      await expect(users.cell(email, 'Company')).toHaveText(/^(BCP, BCPG|BCPG, BCP)$/);
      await expect(users.cell(email, 'Status')).toHaveText('Pending');
    });

    // The sheet's new company is BCPG; the UAT Super user is BCP, so the file moves the user from BCPG to BCP
    test('Super user บริษัทใหม่เห็นผู้ใช้ที่ถูกแก้ผ่านไฟล์', async ({ userManagementPage: users, openAs }) => {
      const [email] = testUsers.unassigned;
      await users.batchDialog.cancelButton.click(); // beforeEach opened it; the user is made Pending in BCPG first
      await users.editUser(email, { role: 'End User', companies: ['BCPG'] });
      const superUser = new UserManagementPage(await openAs('super-user'));
      await superUser.goto();
      await superUser.search(email);
      await expect(superUser.row(email)).toBeHidden();

      await users.uploadBatchButton.click();
      await users.batchDialog.choose(csvFile('users.csv', [HEADER, row(email, 'BCP', 'End User')]));
      await users.batchDialog.uploadButton.click();
      await users.batchDialog.confirm.confirmButton.click();
      await expect(users.batchDialog.root).toBeHidden();

      await superUser.goto();
      await superUser.search(email);
      await expect(superUser.approveButtonOf(email)).toBeVisible();
    });
  });
});

test.describe('TS05-TC03 ตรวจสอบไฟล์ที่มีข้อมูลผิดพลาด', () => {
  // Row numbers count the header as row 1, as in the sheet ("แถว 2" = first data row)
  const invalidFiles: { title: string; rows: () => string[][]; error: RegExp }[] = [
    {
      title: 'Company ที่ไม่มีในระบบ',
      rows: () => [HEADER, row(existingEmail(), 'XYZ', 'End User')],
      error: /Row 2\b/,
    },
    {
      title: 'Role ที่ไม่ใช่ 1 ใน 4 Role',
      rows: () => [HEADER, row(existingEmail(), 'BCP', 'Manager')],
      error: /Row 2\b/,
    },
    {
      title: 'Role 2 ค่าในแถวเดียว',
      rows: () => [HEADER, row(existingEmail(), 'BCP', 'End User, Super User')],
      error: /Row 2\b/,
    },
    {
      title: 'ช่องว่างและ System Admin ใส่ Company ระบุครบทุกแถว',
      rows: () => [
        HEADER,
        row('', 'BCP', 'End User'),
        row(existingEmail(), '', 'End User'),
        row(existingEmail(), 'BCP', ''),
        row(existingEmail(), 'BCP', 'System Admin'),
      ],
      error: /Invalid Data: 4 Rows.*2.*3.*4.*5/,
    },
    {
      title: 'Email ซ้ำ 2 แถว',
      rows: () => [HEADER, row(existingEmail(), 'BCP', 'End User'), row(existingEmail(), 'BCPG', 'End User')],
      error: /Invalid Data: 2 Rows/,
    },
    {
      title: 'Company / Role ตัวพิมพ์หรือเว้นวรรคไม่ตรง',
      rows: () => [
        HEADER,
        row(existingEmail(), 'BCP ', 'End User'),
        row(existingEmail(), 'bcp', 'End User'),
        row(existingEmail(), 'BCP', 'end user'),
      ],
      error: /Invalid Data: 3 Rows/,
    },
  ];

  for (const { title, rows, error } of invalidFiles) {
    test(`${title} ไม่รับทั้งไฟล์`, async ({ userManagementPage: users }) => {
      const dialog = users.batchDialog;

      await dialog.choose(csvFile('users.csv', rows()));

      await expect(dialog.incorrectDataError).toHaveText(error);
      await expect(dialog.reUploadButton).toBeVisible();
      await expect(dialog.uploadButton).toBeDisabled();
    });
  }

  // The file passes the check; the emails are looked up only on Confirm. The other row is the Approved test user with
  // the values it already has, so nothing changes even if the import went through
  test('Email ที่ไม่มีในระบบ กด Confirm แล้วแสดง Import failed และไม่มีผู้ใช้ถูกแก้', async ({
    userManagementPage: users,
  }) => {
    const dialog = users.batchDialog;
    const { role, companies } = APPROVED_DEFAULT;
    await dialog.choose(
      csvFile('users.csv', [
        HEADER,
        row(unknownEmail(), 'BCP', 'End User'),
        row(testUsers.approved, companies[0], role),
      ]),
    );

    await dialog.uploadButton.click();
    await dialog.confirm.confirmButton.click();

    await expect(users.toast.withTitle(IMPORT_FAILED.title)).toContainText(IMPORT_FAILED.message);
    await users.goto();
    await users.search(testUsers.approved);
    await expect(users.cell(testUsers.approved, 'Role')).toHaveText(role);
  });

  test('Re-Upload ไฟล์ที่ถูกต้อง ข้อความ error หายและ Upload กดได้', async ({ page, userManagementPage: users }) => {
    const dialog = users.batchDialog;
    await dialog.choose(csvFile('users.csv', [HEADER, row(existingEmail(), 'XYZ', 'End User')]));
    await expect(dialog.incorrectDataError).toBeVisible();

    const fileChooser = page.waitForEvent('filechooser');
    await dialog.reUploadButton.click();
    await (
      await fileChooser
    ).setFiles(csvFile('users.csv', [HEADER, row(existingEmail(), 'BCP', 'End User')]));

    await expect(dialog.incorrectDataError).toBeHidden();
    await expect(dialog.uploadButton).toBeEnabled();
  });

  test('ลบไฟล์ กลับสู่สถานะเริ่มต้น', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;
    await dialog.choose(csvFile('users.csv', [HEADER, row(existingEmail(), 'XYZ', 'End User')]));

    await dialog.removeFileButton.click();

    await expect(dialog.fileName('users.csv')).toBeHidden();
    await expect(dialog.incorrectDataError).toBeHidden();
    await expect(dialog.uploadButton).toBeDisabled();
  });

  test('ไฟล์อื่นที่คอลัมน์ไม่ใช่ email, role, company ไม่รับ', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;

    await dialog.choose(
      csvFile('other.csv', [
        ['name', 'department', 'phone'],
        ['Somchai', 'Finance', '0812345678'],
      ]),
    );

    await expect(dialog.invalidFileIcon).toBeVisible();
    await expect(dialog.incorrectDataError).toBeVisible();
    await expect(dialog.uploadButton).toBeDisabled();
  });
});

test.describe('TS05-TC04 ตรวจสอบประเภทและขนาดไฟล์', () => {
  test('ไฟล์ .xlsx ไม่รับ', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;

    await dialog.choose({
      name: 'users.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from('not a csv'),
    });

    await expect(dialog.errorText(INVALID_FORMAT)).toBeVisible();
    await expect(dialog.uploadButton).toBeDisabled();
  });

  test('ไฟล์ขนาด 25 MB พอดี รับไฟล์', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;

    await dialog.choose(csvOfSize(MAX_SIZE));

    await expect(dialog.fileName('users.csv')).toBeVisible();
    await expect(dialog.errorText(INVALID_SIZE)).toBeHidden();
  });

  test('ไฟล์เกิน 25 MB ไม่รับ', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;

    await dialog.choose(csvOfSize(MAX_SIZE + 1));

    await expect(dialog.errorText(INVALID_SIZE)).toBeVisible();
    await expect(dialog.uploadButton).toBeDisabled();
  });

  test('ไฟล์มีแค่ header หรือไฟล์ว่าง ไม่รับ', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;

    // UAT: header only → "No data found…"; an empty file has no header either → "Invalid Data: 1 Rows (Row 1)"
    for (const [file, error] of [
      [csvFile('header-only.csv', [HEADER]), dialog.errorText(NO_DATA)],
      [csvFile('empty.csv', []), dialog.incorrectDataError],
    ] as const) {
      await test.step(file.name, async () => {
        await dialog.choose(file);
        await expect(error).toBeVisible();
        await expect(dialog.uploadButton).toBeDisabled();
        await dialog.removeFileButton.click();
      });
    }
  });

  test('คอลัมน์สลับลำดับหรือชื่อไม่ตรง template ไม่รับ', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;
    const files = [
      csvFile('swapped.csv', [
        // Company before Role: the template's order swapped
        ['email', 'company', 'role'],
        [existingEmail(), 'BCP', 'End User'],
      ]),
      csvFile('renamed.csv', [['e-mail', 'role', 'company'], row(existingEmail(), 'BCP', 'End User')]),
    ];

    for (const file of files) {
      await test.step(file.name, async () => {
        await dialog.choose(file);
        await expect(dialog.incorrectDataError).toBeVisible();
        await dialog.removeFileButton.click();
      });
    }
  });

  test('CSV UTF-8 จาก Excel (มี BOM) อ่านได้ถูกต้อง', async ({ userManagementPage: users }) => {
    const dialog = users.batchDialog;

    await dialog.choose(
      csvFile('excel.csv', [HEADER, row(existingEmail(), 'BCP', 'End User')], { bom: true }),
    );

    await expect(dialog.validFileIcon).toBeVisible();
    await expect(dialog.uploadButton).toBeEnabled();
  });
});
