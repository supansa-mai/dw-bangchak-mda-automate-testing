import type { Locator, Page } from '@playwright/test';
import type { FilePayload } from '@helpers/csv';
import { SelectFilter } from '@pages/components/select-filter.component';
import { EmptyStateComponent } from '@pages/components/empty-state.component';
import { PaginationComponent } from '@pages/components/pagination.component';
import { SidebarComponent } from '@pages/components/sidebar.component';
import { ToastComponent } from '@pages/components/toast.component';

export const ROLE_NAMES = ['End User', 'Super User', 'Uploader', 'System Admin'] as const;
export type RoleName = (typeof ROLE_NAMES)[number];

export const COLUMNS = ['Email', 'Name', 'Company', 'Role', 'Status', 'Activation', 'Created Date'] as const;
export type Column = (typeof COLUMNS)[number];

export const TOAST_USER_EDITED = 'Successfully edited user detail';
export const TOAST_USER_APPROVED = 'Successfully approved user';
export const TOAST_USER_REJECTED = 'Successfully rejected user';

export type UserForm = { role?: RoleName; companies?: string[] };

/** Confirm popups: "Update User Detail?", "Approve this user?", "Reject 3 users?", ... */
export class ConfirmDialog {
  readonly root: Locator;
  readonly confirmButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page, title: string | RegExp, confirmLabel: string | RegExp) {
    this.root = page.getByRole('dialog', { name: title });
    this.confirmButton = this.root.getByRole('button', { name: confirmLabel });
    this.cancelButton = this.root.getByRole('button', { name: 'Cancel', exact: true });
  }
}

export class EditUserDialog {
  readonly root: Locator;
  readonly emailInput: Locator;
  readonly nameInput: Locator;
  readonly roleSelect: Locator;
  readonly companySelect: Locator;
  readonly companyClearButton: Locator;
  readonly accountStatusToggle: Locator;
  readonly cancelButton: Locator;
  readonly saveButton: Locator;
  readonly confirm: ConfirmDialog;

  constructor(private readonly page: Page) {
    this.root = page.getByRole('dialog', { name: 'Edit User Detail' });
    this.emailInput = this.root.getByLabel('Email');
    this.nameInput = this.root.getByLabel('Name');
    this.roleSelect = this.root.getByRole('combobox', { name: 'Role' });
    this.companySelect = this.root.getByRole('combobox', { name: /Company/ });
    this.companyClearButton = this.root.getByRole('button', { name: /clear company/i });
    this.accountStatusToggle = this.root.getByRole('switch', { name: /Account Status/ });
    this.cancelButton = this.root.getByRole('button', { name: 'Cancel', exact: true });
    this.saveButton = this.root.getByRole('button', { name: 'Save', exact: true });
    this.confirm = new ConfirmDialog(page, 'Update User Detail?', 'Confirm');
  }

  /** Company options; the list may be rendered outside the dialog */
  companyOption(name: string) {
    return this.page.getByRole('option', { name, exact: true });
  }

  get companyOptions() {
    return this.page.getByRole('option');
  }

  async setRole(role: RoleName) {
    await this.roleSelect.click();
    await this.page.getByRole('option', { name: role, exact: true }).click();
  }

  async searchCompany(keyword: string) {
    await this.companySelect.click();
    await this.companySelect.pressSequentially(keyword);
  }

  /** Replaces the picked companies with `names` */
  async setCompanies(names: string[]) {
    await this.companyClearButton.click();
    await this.companySelect.click();
    for (const name of names) await this.companyOption(name).click();
    await this.page.keyboard.press('Escape');
  }

  async fill({ role, companies }: UserForm) {
    if (role !== undefined) await this.setRole(role);
    if (companies !== undefined) await this.setCompanies(companies);
  }

  /** Save, then Confirm in "Update User Detail?", and wait until both popups close */
  async saveAndConfirm() {
    await this.saveButton.click();
    await this.confirm.confirmButton.click();
    await this.root.waitFor({ state: 'hidden' });
  }
}

export class BatchUploadDialog {
  readonly root: Locator;
  readonly fileInput: Locator;
  readonly browseButton: Locator;
  readonly downloadTemplateButton: Locator;
  readonly uploadButton: Locator;
  readonly cancelButton: Locator;
  readonly reUploadButton: Locator;
  readonly removeFileButton: Locator;
  readonly validFileIcon: Locator;
  readonly confirm: ConfirmDialog;

  constructor(private readonly page: Page) {
    this.root = page.getByRole('dialog', { name: 'Upload to Edit Batch' });
    // The hidden <input type=file> behind Browse / drag-and-drop; setInputFiles needs the input itself
    this.fileInput = this.root.locator('input[type="file"]');
    this.browseButton = this.root.getByRole('button', { name: 'Browse' });
    this.downloadTemplateButton = this.root.getByRole('button', { name: /Download Template/ });
    this.uploadButton = this.root.getByRole('button', { name: 'Upload', exact: true });
    this.cancelButton = this.root.getByRole('button', { name: 'Cancel', exact: true });
    this.reUploadButton = this.root.getByRole('button', { name: 'Re-Upload' });
    this.removeFileButton = this.root.getByRole('button', { name: /remove file|delete file/i });
    // Verify on the real page: how the "file is valid" check icon is exposed
    this.validFileIcon = this.root.getByRole('img', { name: /valid|success/i });
    this.confirm = new ConfirmDialog(page, 'Edit User Detail?', 'Confirm');
  }

  /** The text that names the file once it is picked */
  fileName(name: string) {
    return this.root.getByText(name, { exact: true });
  }

  /** "Incorrect Data (Row 2)" / "Incorrect Data: 2 Rows (Row 2, 3)" */
  get incorrectDataError() {
    return this.root.getByText(/^Incorrect Data/);
  }

  errorText(text: string) {
    return this.root.getByText(text, { exact: true });
  }

  /** Count of one role in the summary of "Edit User Detail?" (and `Total`) */
  summaryCount(label: RoleName | 'Total') {
    return this.confirm.root
      .getByRole('row', { name: new RegExp(`^${label}\\b`) })
      .getByRole('cell')
      .last();
  }

  async choose(file: FilePayload) {
    await this.fileInput.setInputFiles(file);
  }

  async downloadTemplate() {
    const download = this.page.waitForEvent('download');
    await this.downloadTemplateButton.click();
    return download;
  }
}

export class UserManagementPage {
  readonly heading: Locator;
  readonly uploadBatchButton: Locator;
  readonly searchInput: Locator;
  readonly statusFilter: SelectFilter;
  readonly roleFilter: SelectFilter;
  readonly companyFilter: SelectFilter;
  readonly table: Locator;
  readonly rows: Locator;
  /** Super user only: "Selected 0 items" with bulk Approve / Reject */
  readonly bulk: { selected: Locator; approveButton: Locator; rejectButton: Locator; selectAll: Locator };
  readonly editDialog: EditUserDialog;
  readonly batchDialog: BatchUploadDialog;
  readonly approveDialog: ConfirmDialog;
  readonly rejectDialog: ConfirmDialog;
  /** Shown when another Super user changed one of the picked users first; nothing is saved */
  readonly statusUpdatedDialog: { root: Locator; refreshButton: Locator };
  readonly emptyState: EmptyStateComponent;
  readonly pagination: PaginationComponent;
  readonly sidebar: SidebarComponent;
  readonly toast: ToastComponent;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'User Management', level: 1 });
    this.uploadBatchButton = page.getByRole('button', { name: 'Upload to Edit Batch' });
    this.searchInput = page.getByPlaceholder('Search by Email or Name');
    // Each shows "All Statuses" / "All Roles" / "All Companies" until an option is picked
    this.statusFilter = new SelectFilter(page, 'กรองตามสถานะ');
    this.roleFilter = new SelectFilter(page, 'กรองตาม Role');
    this.companyFilter = new SelectFilter(page, 'กรองตามบริษัท');
    // A section of role=row divs, not a <table>: data rows have plain divs for cells
    this.table = page.getByRole('region', { name: 'ตารางผู้ใช้งาน' });
    this.rows = this.table.getByRole('row').filter({ hasNot: page.getByRole('columnheader') });
    this.bulk = {
      selected: page.getByText(/^Selected \d+ items?$/i),
      approveButton: page.getByRole('button', { name: /^Approve( \(\d+\))?$/ }).first(),
      rejectButton: page.getByRole('button', { name: /^Reject( \(\d+\))?$/ }).first(),
      selectAll: this.table.getByRole('checkbox', { name: 'Select every waiting user' }),
    };
    this.editDialog = new EditUserDialog(page);
    this.batchDialog = new BatchUploadDialog(page);
    this.approveDialog = new ConfirmDialog(page, /^Approve (this user|\d+ users)\?$/, /^Approve/);
    this.rejectDialog = new ConfirmDialog(page, /^Reject (this user|\d+ users)\?$/, /^Reject/);
    const statusUpdated = page.getByRole('dialog', { name: 'User Status Updated' });
    this.statusUpdatedDialog = {
      root: statusUpdated,
      refreshButton: statusUpdated.getByRole('button', { name: 'Refresh' }),
    };
    this.emptyState = new EmptyStateComponent(page);
    this.pagination = new PaginationComponent(page);
    this.sidebar = new SidebarComponent(page);
    this.toast = new ToastComponent(page);
  }

  async goto() {
    await this.page.goto('/dashboard/users');
  }

  columnHeader(column: Column) {
    // The sort button inside the header cell: clicking the cell itself may miss it
    return this.table.getByRole('button', { name: `Sort by ${column}`, exact: true });
  }

  row(email: string) {
    return this.rows.filter({ has: this.page.getByText(email, { exact: true }) });
  }

  /**
   * Data cells only: each holds its text in a <span>. The Super user's checkbox cell (empty on Approved rows) and the
   * edit/approve cell don't, so they are skipped.
   */
  private dataCells(row: Locator) {
    return row.locator('xpath=./div[span]');
  }

  cell(email: string, column: Column) {
    return this.dataCells(this.row(email)).nth(COLUMNS.indexOf(column));
  }

  checkboxOf(email: string) {
    return this.row(email).getByRole('checkbox');
  }

  editButtonOf(email: string) {
    return this.row(email).getByRole('button', { name: `Edit ${email}`, exact: true });
  }

  approveButtonOf(email: string) {
    return this.row(email).getByRole('button', { name: /approve/i });
  }

  rejectButtonOf(email: string) {
    return this.row(email).getByRole('button', { name: /reject/i });
  }

  /** Texts of one column on the current page, top to bottom */
  async columnTexts(column: Column) {
    const index = COLUMNS.indexOf(column);
    return this.rows.evaluateAll(
      (rows, i) =>
        rows.map((row) => {
          const cells = [...row.querySelectorAll(':scope > div:has(> span)')];
          return cells[i]?.textContent?.trim() ?? '';
        }),
      index,
    );
  }

  async search(keyword: string) {
    await this.searchInput.fill(keyword);
  }

  async openEditDialog(email: string) {
    await this.search(email);
    await this.editButtonOf(email).click();
  }

  /** System Admin: change Role/Company of one user and confirm */
  async editUser(email: string, changes: UserForm) {
    await this.openEditDialog(email);
    await this.editDialog.fill(changes);
    await this.editDialog.saveAndConfirm();
  }

  async setAccountStatus(email: string, active: boolean) {
    await this.openEditDialog(email);
    await this.editDialog.accountStatusToggle.setChecked(active);
    await this.editDialog.saveAndConfirm();
  }

  /** Super user: reject one user and wait for the popup to close */
  async rejectUser(email: string) {
    await this.search(email);
    await this.rejectButtonOf(email).click();
    await this.rejectDialog.confirmButton.click();
    await this.rejectDialog.root.waitFor({ state: 'hidden' });
  }

  /**
   * The first `count` of `pool` that are still Unassigned, for tests that approve users for good.
   * Throws when too few are left, so the run says to top up the pool instead of failing somewhere later
   */
  async takeUnassigned(pool: string[], count: number) {
    const picked: string[] = [];
    for (const email of pool) {
      if (picked.length === count) break;
      await this.search(email);
      await this.row(email).waitFor();
      if ((await this.cell(email, 'Status').innerText()) === '-') picked.push(email);
    }
    if (picked.length < count) {
      throw new Error(
        `Only ${picked.length} of ${count} Unassigned users left in the pool: add more emails in .env`,
      );
    }
    return picked;
  }

  /** Clean-up as a Super user: puts a Pending user back to Unassigned; does nothing when it isn't listed */
  async rejectIfPending(email: string) {
    await this.search(email);
    await this.row(email).or(this.emptyState.title).waitFor();
    if (await this.rejectButtonOf(email).isVisible()) await this.rejectUser(email);
  }

  async statusOf(email: string) {
    await this.search(email);
    await this.cell(email, 'Status').waitFor();
    return (await this.cell(email, 'Status').innerText()).trim();
  }

  /** Clean-up as a System Admin: sets Role and Company only when they differ (Save stays disabled otherwise) */
  async ensureUser(email: string, { role, companies }: Required<UserForm>) {
    await this.search(email);
    await this.cell(email, 'Role').waitFor();
    const sameRole = (await this.cell(email, 'Role').innerText()).trim() === role;
    const sameCompanies = (await this.cell(email, 'Company').innerText()).trim() === companies.join(', ');
    if (!sameRole || !sameCompanies) await this.editUser(email, { role, companies });
  }

  /** Clean-up as a System Admin: turns a user back on when a test left it Inactive */
  async ensureActive(email: string) {
    await this.search(email);
    await this.cell(email, 'Activation').waitFor();
    if ((await this.cell(email, 'Activation').textContent())?.trim() !== 'Active') {
      await this.setAccountStatus(email, true);
    }
  }
}
