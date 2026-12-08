import { test, expect } from '@fixtures';
import { uniqueName } from '@helpers/test-data';

// Saving a duplicate name creates a company that can't be deleted if the app lets it through: check by hand first
const UNSAFE_DUPLICATE_SUBMIT = 'Submits a duplicate name on UAT: check by hand that the app blocks it first';

test.beforeEach(async ({ companyManagementPage: companies }) => {
  await companies.goto();
});

test.describe('TS02-TC01 System Admin สามารถเพิ่มบริษัทใหม่', () => {
  test('เปิด modal Add new company เห็นฟิลด์ครบ', async ({ companyManagementPage: companies }) => {
    const dialog = companies.addDialog;

    await companies.openAddDialog();

    await expect(dialog.root).toBeVisible();
    await expect(dialog.companyNameInput).toBeEmpty();
    await expect(dialog.mainCompanyInput).toHaveText('Select Main Company');
    await expect(dialog.cancelButton).toBeVisible();
    await expect(dialog.submitButton).toBeVisible();
  });

  // Adding a company, with and without Main Company, is the first part of the one test in edit-company.spec.ts that
  // creates companies (they can't be deleted)
});

test.describe('TS02-TC02 ตรวจสอบ Main Company dropdown (Optional)', () => {
  test.beforeEach(async ({ companyManagementPage: companies }) => {
    await companies.openAddDialog();
  });

  test('เปิด dropdown แสดงบริษัทในระบบให้เลือก', async ({ companyManagementPage: companies }) => {
    const dialog = companies.addDialog;

    await dialog.openMainCompanyList();

    for (const name of ['BCP', 'BCPG', 'BBGI']) {
      await expect(dialog.mainCompanyOption(name)).toBeVisible();
    }
  });

  test('พิมพ์ค้นหาแล้วแสดงเฉพาะบริษัทที่ตรง และเลือกได้', async ({ companyManagementPage: companies }) => {
    const dialog = companies.addDialog;

    await dialog.searchMainCompany('BBG');

    await expect(dialog.mainCompanyOption('BBGI')).toBeVisible();
    await expect(dialog.mainCompanyOption('BCP')).toBeHidden();
    await dialog.mainCompanyOption('BBGI').click();
    await expect(dialog.mainCompanyInput).toHaveText('BBGI');
  });

  test('ลบ Main Company ที่เลือกออกได้', async ({ companyManagementPage: companies }) => {
    const dialog = companies.addDialog;
    await dialog.selectMainCompany('BCP');
    await expect(dialog.mainCompanyInput).toHaveText('BCP');

    await dialog.mainCompanyClearButton.click();

    await expect(dialog.mainCompanyInput).toHaveText('Select Main Company');
    await expect(dialog.mainCompanyClearButton).toBeHidden();
  });
});

test.describe('TS02-TC03 ตรวจสอบ validation ของ Company Name', () => {
  test('ไม่กรอก Company Name ปุ่ม Add กดไม่ได้', async ({ companyManagementPage: companies }) => {
    await companies.openAddDialog();

    await expect(companies.addDialog.submitButton).toBeDisabled();
  });

  test('กรอกเว้นวรรคอย่างเดียว ปุ่ม Add กดไม่ได้', async ({ companyManagementPage: companies }) => {
    await companies.openAddDialog();
    await companies.addDialog.fill({ name: '   ' });

    await expect(companies.addDialog.submitButton).toBeDisabled();
  });

  test('ชื่อซ้ำกับบริษัทที่มีอยู่ แสดง error และไม่บันทึก', async ({ companyManagementPage: companies }) => {
    test.fixme(true, UNSAFE_DUPLICATE_SUBMIT);
    const dialog = companies.addDialog;
    await companies.openAddDialog();
    await dialog.fill({ name: 'BCP' });

    await dialog.submit();

    await expect(dialog.duplicateNameError).toBeVisible();
    await expect(dialog.submitButton).toBeDisabled();
    await expect(dialog.root).toBeVisible();
  });

  // Names are compared as typed, without trimming (RR-07)
  test('ชื่อซ้ำที่มีเว้นวรรคหน้า/หลัง แสดง error และไม่บันทึก', async ({ companyManagementPage: companies }) => {
    test.fixme(true, UNSAFE_DUPLICATE_SUBMIT);
    const dialog = companies.addDialog;
    await companies.openAddDialog();
    await dialog.fill({ name: ' BCP ' });

    await dialog.submit();

    await expect(dialog.duplicateNameError).toBeVisible();
    await expect(dialog.submitButton).toBeDisabled();
  });

  test('กด Cancel หรือ X ปิด modal โดยไม่บันทึก', async ({ companyManagementPage: companies }) => {
    const dialog = companies.addDialog;
    const name = uniqueName();

    for (const closeWith of [dialog.cancelButton, dialog.closeButton]) {
      await companies.openAddDialog();
      await dialog.fill({ name });
      await closeWith.click();
      await expect(dialog.root).toBeHidden();
    }

    await companies.search(name);
    await expect(companies.emptyState.title).toBeVisible();
  });
});
