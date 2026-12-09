import type { Locator, Page } from '@playwright/test';
import { EmptyStateComponent } from '@pages/components/empty-state.component';
import { PaginationComponent } from '@pages/components/pagination.component';
import { SidebarComponent } from '@pages/components/sidebar.component';
import { ToastComponent } from '@pages/components/toast.component';
import { openPage } from '@helpers/navigation';

export const TOAST_COMPANY_ADDED = 'Successfully added new company';
export const TOAST_COMPANY_EDITED = 'Successfully edited company';

export type CompanyForm = { name?: string; mainCompany?: string };

/** The Add new company / Edit company detail modal; both have the same fields */
export class CompanyDialogComponent {
  readonly root: Locator;
  readonly companyNameInput: Locator;
  readonly mainCompanyInput: Locator;
  readonly mainCompanySearchInput: Locator;
  readonly mainCompanyClearButton: Locator;
  readonly duplicateNameError: Locator;
  readonly cancelButton: Locator;
  readonly closeButton: Locator;
  readonly submitButton: Locator;

  constructor(
    private readonly page: Page,
    mode: 'add' | 'edit',
  ) {
    this.root = page.getByRole('dialog', {
      name: mode === 'add' ? 'Add new company' : 'Edit company detail',
    });
    this.companyNameInput = this.root.getByRole('textbox', { name: /^Company Name/ });
    // A button that shows the picked company, or "Select Main Company" when none
    this.mainCompanyInput = this.root.getByRole('button', { name: 'Main Company (Optional)', exact: true });
    this.mainCompanySearchInput = this.root.getByRole('textbox', { name: 'Search Company' });
    this.mainCompanyClearButton = this.root.getByRole('button', { name: 'Clear Main Company (Optional)' });
    this.duplicateNameError = this.root.getByText('This company already exists.', { exact: true });
    this.cancelButton = this.root.getByRole('button', { name: 'Cancel', exact: true });
    this.closeButton = this.root.getByRole('button', { name: 'Close', exact: true });
    this.submitButton = this.root.getByRole('button', { name: mode === 'add' ? 'Add' : 'Save', exact: true });
  }

  private get mainCompanyList() {
    return this.root.getByRole('listbox', { name: 'Main Company (Optional)' });
  }

  mainCompanyOption(name: string) {
    return this.mainCompanyList.getByRole('option', { name, exact: true });
  }

  get mainCompanyOptions() {
    return this.mainCompanyList.getByRole('option');
  }

  async openMainCompanyList() {
    await this.mainCompanyInput.click();
  }

  /** Types in the list's "Search Company" box; opens the list first if it is closed */
  async searchMainCompany(keyword: string) {
    if (!(await this.mainCompanySearchInput.isVisible())) await this.openMainCompanyList();
    await this.mainCompanySearchInput.fill(keyword);
  }

  async selectMainCompany(name: string) {
    await this.openMainCompanyList();
    await this.mainCompanyOption(name).click();
  }

  async fill({ name, mainCompany }: CompanyForm) {
    if (name !== undefined) await this.companyNameInput.fill(name);
    if (mainCompany !== undefined) await this.selectMainCompany(mainCompany);
  }

  async submit() {
    await this.submitButton.click();
  }
}

export class CompanyManagementPage {
  readonly heading: Locator;
  readonly addNewCompanyButton: Locator;
  readonly searchInput: Locator;
  readonly table: Locator;
  readonly rows: Locator;
  readonly emptyState: EmptyStateComponent;
  readonly pagination: PaginationComponent;
  readonly addDialog: CompanyDialogComponent;
  readonly editDialog: CompanyDialogComponent;
  readonly sidebar: SidebarComponent;
  readonly toast: ToastComponent;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Company Management', level: 1 });
    this.addNewCompanyButton = page.getByRole('button', { name: 'Add New Company' });
    this.searchInput = page.getByPlaceholder('Search by Company Name');
    // A section of role=row divs, not a <table>: data rows have plain divs for cells
    this.table = page.getByRole('region', { name: 'ตารางบริษัท' });
    this.rows = this.table.getByRole('row').filter({ hasNot: page.getByRole('columnheader') });
    this.emptyState = new EmptyStateComponent(page);
    this.pagination = new PaginationComponent(page);
    this.addDialog = new CompanyDialogComponent(page, 'add');
    this.editDialog = new CompanyDialogComponent(page, 'edit');
    this.sidebar = new SidebarComponent(page);
    this.toast = new ToastComponent(page);
  }

  async goto() {
    await openPage(this.page, '/dashboard/company-management', this.searchInput);
  }

  columnHeader(name: 'Company Name' | 'Main Company') {
    // The sort button inside the header cell: clicking the cell itself may miss it
    return this.table.getByRole('button', { name: `Sort by ${name}`, exact: true });
  }

  row(companyName: string) {
    return this.rows.filter({ has: this.page.getByText(companyName, { exact: true }) });
  }

  /** Main Company cell of a company's row (2nd column) */
  mainCompanyOf(companyName: string) {
    return this.row(companyName).locator(':scope > div').nth(1);
  }

  editButtonOf(companyName: string) {
    // Named "แก้ไข <company>" on this page (the user list uses "Edit <email>")
    return this.row(companyName).getByRole('button', { name: `แก้ไข ${companyName}`, exact: true });
  }

  /** Texts of one column on the current page, top to bottom (0 = Company Name, 1 = Main Company) */
  async columnTexts(index: 0 | 1) {
    return this.rows.evaluateAll(
      (rows, i) => rows.map((r) => r.querySelectorAll(':scope > div')[i]?.textContent?.trim() ?? ''),
      index,
    );
  }

  async search(keyword: string) {
    await this.searchInput.fill(keyword);
  }

  async openAddDialog() {
    await this.addNewCompanyButton.click();
  }

  async openEditDialog(companyName: string) {
    await this.search(companyName);
    await this.editButtonOf(companyName).click();
  }

  /** Adds a company and waits until the modal closes */
  async addCompany(company: Required<Pick<CompanyForm, 'name'>> & CompanyForm) {
    await this.openAddDialog();
    await this.addDialog.fill(company);
    await this.addDialog.submit();
    await this.addDialog.root.waitFor({ state: 'hidden' });
  }

  async editCompany(companyName: string, changes: CompanyForm) {
    await this.openEditDialog(companyName);
    await this.editDialog.fill(changes);
    await this.editDialog.submit();
    await this.editDialog.root.waitFor({ state: 'hidden' });
  }
}
