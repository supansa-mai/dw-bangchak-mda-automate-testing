import type { Locator, Page } from '@playwright/test';
import { CompanyMultiSelect } from '@pages/components/company-multi-select.component';
import { ConfirmDialog } from '@pages/components/confirm-dialog.component';
import { EmptyStateComponent } from '@pages/components/empty-state.component';
import { PaginationComponent } from '@pages/components/pagination.component';
import { SidebarComponent } from '@pages/components/sidebar.component';
import { ToastComponent } from '@pages/components/toast.component';
import { openPage } from '@helpers/navigation';
import {
  DELETE_REPORT_MESSAGE,
  ReportTemplateDetailPage,
  ReportTemplateList,
  ReportTemplateWizard,
  TOAST_REPORT_ADDED,
  TOAST_REPORT_DELETED,
  TOAST_REPORT_EDITED,
  type ReportTemplateForm,
} from '@pages/report-template.components';

// The list and Add pages were read on DEV (Report&Section isn't on UAT yet); the detail, edit and delete wording
// comes from the sheet, since Figma couldn't be read: check those against the real page first
export const TOAST_SECTION_ADDED = 'Successfully added section template';
export const TOAST_SECTION_EDITED = 'Successfully edited section template';
export const TOAST_SECTION_DELETED = 'Successfully deleted section template';
export const SECTION_NAME_EXISTS = 'This section name already exists';

/** Specs skip on UAT until the page is deployed there */
export const NOT_ON_UAT = 'Report&Section is not on UAT yet: the page only says "อยู่ระหว่างการออกแบบ"';

export const SECTION_COLUMNS = ['Section Template Name', 'Company', 'Updated by', 'Last Updated'] as const;
export type SectionColumn = (typeof SECTION_COLUMNS)[number];
export const SORTABLE_SECTION_COLUMNS = ['Section Template Name', 'Updated by', 'Last Updated'] as const;

export type SectionTemplateForm = {
  name?: string;
  companies?: string[];
  systemPrompt?: string;
  writingGuidance?: string;
};

/** Add New Section Template and its edit page: the same four fields; Add confirms with "Add", edit with "Save" */
export class SectionTemplateFormPage {
  readonly heading: Locator;
  readonly backButton: Locator;
  readonly nameInput: Locator;
  readonly company: CompanyMultiSelect;
  readonly systemPromptInput: Locator;
  /** "Writing Guidance" on the page; the sheet calls it Design Guidance */
  readonly writingGuidanceInput: Locator;
  readonly cancelButton: Locator;
  /** Add (new) or Save (edit) */
  readonly submitButton: Locator;
  readonly discardButton: Locator;
  readonly duplicateNameError: Locator;
  readonly confirm: ConfirmDialog;
  readonly discardDialog: ConfirmDialog;

  constructor(page: Page, mode: 'add' | 'edit') {
    const main = page.getByRole('main');
    this.heading = main.getByRole('heading', { level: 1 });
    this.backButton = main.getByRole('button', { name: 'Back', exact: true });
    this.nameInput = main.getByRole('textbox', { name: 'Section Template Name' });
    this.company = new CompanyMultiSelect(page, main);
    this.systemPromptInput = main.getByRole('textbox', { name: 'System Prompt' });
    this.writingGuidanceInput = main.getByRole('textbox', { name: 'Writing Guidance' });
    this.cancelButton = main.getByRole('button', { name: 'Cancel', exact: true });
    this.submitButton = main.getByRole('button', { name: mode === 'add' ? 'Add' : 'Save', exact: true });
    this.discardButton = main.getByRole('button', { name: 'Discard', exact: true });
    this.duplicateNameError = main.getByText(SECTION_NAME_EXISTS);
    this.confirm =
      mode === 'add'
        ? new ConfirmDialog(page, 'Add New Section Template?', 'Add')
        : new ConfirmDialog(page, 'Save this Section Template?', 'Save');
    this.discardDialog = new ConfirmDialog(page, 'Discard Changes?', 'Discard');
  }

  get keepEditingButton() {
    return this.discardDialog.root.getByRole('button', { name: 'Keep Editing', exact: true });
  }

  async fill({ name, companies, systemPrompt, writingGuidance }: SectionTemplateForm) {
    if (name !== undefined) await this.nameInput.fill(name);
    if (companies !== undefined) await this.company.select(companies);
    if (systemPrompt !== undefined) await this.systemPromptInput.fill(systemPrompt);
    if (writingGuidance !== undefined) await this.writingGuidanceInput.fill(writingGuidance);
  }

  /** Add/Save, then the same button in the confirm popup */
  async submitAndConfirm() {
    await this.submitButton.click();
    await this.confirm.confirmButton.click();
  }
}

/** Section Template Detail: the saved values, read only, with Edit and Delete */
export class SectionTemplateDetailPage {
  readonly heading: Locator;
  readonly breadcrumb: Locator;
  readonly editButton: Locator;
  readonly deleteButton: Locator;
  readonly nameInput: Locator;
  readonly systemPromptInput: Locator;
  readonly writingGuidanceInput: Locator;

  constructor(page: Page) {
    const main = page.getByRole('main');
    this.heading = main.getByRole('heading', { level: 1 });
    this.breadcrumb = page.getByRole('navigation', { name: /breadcrumb/i });
    this.editButton = main.getByRole('button', { name: 'Edit', exact: true });
    this.deleteButton = main.getByRole('button', { name: /^Delete/ });
    this.nameInput = main.getByRole('textbox', { name: 'Section Template Name' });
    this.systemPromptInput = main.getByRole('textbox', { name: 'System Prompt' });
    this.writingGuidanceInput = main.getByRole('textbox', { name: 'Writing Guidance' });
  }
}

/** The Section Template tab of Report & Section: a searchable, company-filtered table of section templates */
export class SectionTemplateList {
  readonly region: Locator;
  readonly searchInput: Locator;
  readonly companyFilter: CompanyMultiSelect;
  readonly table: Locator;
  readonly rows: Locator;
  readonly noDataTitle: Locator;
  readonly emptyState: EmptyStateComponent;

  constructor(private readonly page: Page) {
    this.region = page.getByRole('region', { name: 'Section templates' });
    this.searchInput = this.region.getByRole('textbox', { name: 'Search by Section Template Name' });
    this.companyFilter = new CompanyMultiSelect(page, this.region);
    this.table = this.region.getByRole('table', { name: 'Section templates' });
    this.rows = this.table.getByRole('row').filter({ has: page.getByRole('cell') });
    this.noDataTitle = this.region.getByText('No section template available yet', { exact: true });
    this.emptyState = new EmptyStateComponent(page);
  }

  row(name: string) {
    return this.rows.filter({ has: this.page.getByRole('cell', { name, exact: true }) });
  }

  cell(name: string, column: SectionColumn) {
    return this.row(name).getByRole('cell').nth(SECTION_COLUMNS.indexOf(column));
  }

  columnHeader(column: (typeof SORTABLE_SECTION_COLUMNS)[number]) {
    return this.table.getByRole('button', { name: `Sort by ${column}`, exact: true });
  }

  // Verify on the real page: the action buttons' names (other lists name them "<action> <record>")
  viewButtonOf(name: string) {
    return this.row(name).getByRole('button', { name: `View ${name}`, exact: true });
  }

  editButtonOf(name: string) {
    return this.row(name).getByRole('button', { name: `Edit ${name}`, exact: true });
  }

  deleteButtonOf(name: string) {
    return this.row(name).getByRole('button', { name: `Delete ${name}`, exact: true });
  }

  async columnTexts(column: SectionColumn) {
    return this.rows.evaluateAll(
      (rows, i) => rows.map((r) => r.querySelectorAll('[role=cell]')[i]?.textContent?.trim() ?? ''),
      SECTION_COLUMNS.indexOf(column),
    );
  }

  /** Searches are debounced: waits until no row without `keyword` is left */
  async search(keyword: string) {
    await this.searchInput.fill(keyword);
    await this.rows.filter({ hasNotText: keyword }).first().waitFor({ state: 'detached' });
  }
}

export class ReportSectionPage {
  readonly heading: Locator;
  readonly reportTemplateTab: Locator;
  readonly sectionTemplateTab: Locator;
  readonly addSectionTemplateButton: Locator;
  readonly addReportTemplateButton: Locator;
  readonly reports: ReportTemplateList;
  readonly reportWizard: ReportTemplateWizard;
  readonly reportDetail: ReportTemplateDetailPage;
  readonly deleteReportDialog: ConfirmDialog;
  readonly sections: SectionTemplateList;
  readonly addSectionForm: SectionTemplateFormPage;
  readonly editSectionForm: SectionTemplateFormPage;
  readonly sectionDetail: SectionTemplateDetailPage;
  readonly deleteSectionDialog: ConfirmDialog;
  readonly pagination: PaginationComponent;
  readonly sidebar: SidebarComponent;
  readonly toast: ToastComponent;

  constructor(private readonly page: Page) {
    // "Report & Section" on DEV; the sidebar link is "Report&Section"
    this.heading = page.getByRole('heading', { name: /^Report ?& ?Section$/, level: 1 });
    this.reportTemplateTab = page.getByRole('tab', { name: 'Report Template', exact: true });
    this.sectionTemplateTab = page.getByRole('tab', { name: 'Section Template', exact: true });
    this.addSectionTemplateButton = page.getByRole('button', { name: 'Add New Section Template' });
    this.addReportTemplateButton = page.getByRole('button', { name: 'Add New Report Template' });
    this.reports = new ReportTemplateList(page);
    this.reportWizard = new ReportTemplateWizard(page);
    this.reportDetail = new ReportTemplateDetailPage(page);
    this.deleteReportDialog = new ConfirmDialog(page, 'Delete this report template?', 'Delete');
    this.sections = new SectionTemplateList(page);
    this.addSectionForm = new SectionTemplateFormPage(page, 'add');
    this.editSectionForm = new SectionTemplateFormPage(page, 'edit');
    this.sectionDetail = new SectionTemplateDetailPage(page);
    this.deleteSectionDialog = new ConfirmDialog(page, 'Delete this section template?', 'Delete');
    this.pagination = new PaginationComponent(page);
    this.sidebar = new SidebarComponent(page);
    this.toast = new ToastComponent(page);
  }

  async goto() {
    await openPage(this.page, '/dashboard/report-section', this.reportTemplateTab);
  }

  async gotoSections() {
    await this.goto();
    await this.sectionTemplateTab.click();
    await this.sections.searchInput.waitFor();
  }

  async openAddSection() {
    await this.gotoSections();
    await this.addSectionTemplateButton.click();
    await this.addSectionForm.nameInput.waitFor();
  }

  /** Adds a section template through the page and waits for the list; returns the name */
  async addSection(section: Required<SectionTemplateForm>) {
    await this.openAddSection();
    await this.addSectionForm.fill(section);
    await this.addSectionForm.submitAndConfirm();
    await this.toast.withTitle(TOAST_SECTION_ADDED).waitFor();
    return section.name;
  }

  async openEditSection(name: string) {
    await this.gotoSections();
    await this.sections.search(name);
    await this.sections.editButtonOf(name).click();
    await this.editSectionForm.nameInput.waitFor();
  }

  async editSection(name: string, changes: SectionTemplateForm) {
    await this.openEditSection(name);
    await this.editSectionForm.fill(changes);
    await this.editSectionForm.submitAndConfirm();
    await this.toast.withTitle(TOAST_SECTION_EDITED).waitFor();
  }

  /** Clean-up: deletes the section template if a test left it behind */
  async deleteSectionIfPresent(name: string) {
    await this.gotoSections();
    await this.sections.search(name);
    await this.sections.row(name).or(this.sections.emptyState.title).first().waitFor();
    if (await this.sections.row(name).isVisible()) await this.deleteSection(name);
  }

  async deleteSection(name: string) {
    await this.gotoSections();
    await this.sections.search(name);
    await this.sections.deleteButtonOf(name).click();
    await this.deleteSectionDialog.confirmButton.click();
    await this.toast.withTitle(TOAST_SECTION_DELETED).waitFor();
  }

  async gotoReports() {
    await this.goto();
    await this.reports.searchInput.waitFor();
  }

  async openAddReport() {
    await this.gotoReports();
    await this.addReportTemplateButton.click();
    await this.reportWizard.nameInput.waitFor();
  }

  /** Step 1 filled in, then Next: lands on Step 2 */
  async openReportStep2(info: Required<ReportTemplateForm>) {
    await this.openAddReport();
    await this.reportWizard.fillInformation(info);
    await this.reportWizard.nextButton.click();
    await this.reportWizard.library.waitFor();
  }

  /** Steps 1-2 filled in, then Next: lands on Step 3 with its defaults */
  async openReportStep3(template: Required<ReportTemplateForm> & { sections: string[] }) {
    await this.openReportStep2(template);
    await this.reportWizard.pickSections(template.sections);
    await this.reportWizard.nextButton.click();
    await this.reportWizard.tab('Cover').waitFor();
  }

  /** Adds a report template with Step 3's defaults; returns the name */
  async addReport(template: Required<ReportTemplateForm> & { sections: string[] }) {
    await this.openReportStep3(template);
    await this.reportWizard.nextButton.click();
    await this.reportWizard.confirm.confirmButton.click();
    await this.toast.withTitle(TOAST_REPORT_ADDED).waitFor();
    return template.name;
  }

  async openReportDetail(name: string) {
    await this.gotoReports();
    await this.reports.search(name);
    await this.reports.card(name).click();
    await this.reportDetail.editButton.waitFor();
  }

  async openEditReport(name: string) {
    await this.openReportDetail(name);
    await this.reportDetail.editButton.click();
    await this.reportDetail.saveButton.waitFor();
  }

  async editReport(name: string, { name: newName, companies }: ReportTemplateForm) {
    await this.openEditReport(name);
    if (newName !== undefined) await this.reportDetail.nameInput.fill(newName);
    if (companies !== undefined) await this.reportDetail.company.select(companies);
    await this.reportDetail.saveAndConfirm();
    await this.toast.withTitle(TOAST_REPORT_EDITED).waitFor();
  }

  async openReportMenu(name: string, item: 'Edit' | 'Delete') {
    await this.gotoReports();
    await this.reports.search(name);
    await this.reports.menuButtonOf(name).click();
    await (item === 'Edit' ? this.reports.editMenuItem : this.reports.deleteMenuItem).click();
  }

  async deleteReport(name: string) {
    await this.openReportMenu(name, 'Delete');
    await this.deleteReportDialog.root.getByText(DELETE_REPORT_MESSAGE).waitFor();
    await this.deleteReportDialog.confirmButton.click();
    await this.toast.withTitle(TOAST_REPORT_DELETED).waitFor();
  }

  /** Clean-up: deletes the report template if a test left it behind */
  async deleteReportIfPresent(name: string) {
    await this.gotoReports();
    await this.reports.search(name);
    await this.reports.card(name).or(this.reports.emptyState.title).first().waitFor();
    if (await this.reports.card(name).isVisible()) await this.deleteReport(name);
  }
}
