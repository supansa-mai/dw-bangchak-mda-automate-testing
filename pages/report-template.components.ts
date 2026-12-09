import type { Locator, Page } from '@playwright/test';
import { CompanyMultiSelect } from '@pages/components/company-multi-select.component';
import { ConfirmDialog } from '@pages/components/confirm-dialog.component';
import { EmptyStateComponent } from '@pages/components/empty-state.component';

// Read on DEV: the Report Template tab's search and Company filter, and Step 1. Step 2, Step 3, the cards, detail and
// edit pages come from the sheet (DEV had no templates and Figma couldn't be read): check them on the real page first
export const TOAST_REPORT_ADDED = 'Successfully added report template';
export const TOAST_REPORT_EDITED = 'Successfully edited report template';
export const TOAST_REPORT_DELETED = 'Successfully deleted report template';
export const TOAST_SECTIONS_UPDATED = 'Successfully updated section template';
export const REPORT_NAME_EXISTS = 'This report template name already exists.';
export const DELETE_REPORT_MESSAGE =
  "Existing reports won't be affected, but users won't be able to select this template for new reports.";
export const DESIGN_TABS = ['Cover', 'Contents', 'Header and footer', 'Colours and font', 'Paper'] as const;

export type ReportTemplateForm = { name?: string; companies?: string[] };

/** The Report Template tab: a searchable, company-filtered grid of template cards */
export class ReportTemplateList {
  readonly searchInput: Locator;
  readonly companyFilter: CompanyMultiSelect;
  /** Verify on the real page: how a card is exposed (taken as a list item holding the template's name) */
  readonly cards: Locator;
  readonly noDataTitle: Locator;
  readonly emptyState: EmptyStateComponent;

  constructor(private readonly page: Page) {
    const main = page.getByRole('main');
    this.searchInput = main.getByRole('textbox', { name: 'Search by Report Template Name' });
    this.companyFilter = new CompanyMultiSelect(page, main);
    this.cards = main
      .getByRole('listitem')
      .filter({ has: page.getByRole('button', { name: /^More actions/ }) });
    this.noDataTitle = main.getByText('No reports template available yet', { exact: true });
    this.emptyState = new EmptyStateComponent(page);
  }

  /** The card of a template, found by its name (the title line reads "<companies> | <name>") */
  card(name: string) {
    return this.cards.filter({ hasText: name });
  }

  menuButtonOf(name: string) {
    return this.card(name).getByRole('button', { name: /^More actions/ });
  }

  get editMenuItem() {
    return this.page.getByRole('menuitem', { name: 'Edit', exact: true });
  }

  get deleteMenuItem() {
    return this.page.getByRole('menuitem', { name: 'Delete', exact: true });
  }

  /** Searches are debounced: waits until no card without `keyword` is left */
  async search(keyword: string) {
    await this.searchInput.fill(keyword);
    await this.cards.filter({ hasNotText: keyword }).first().waitFor({ state: 'detached' });
  }
}

/** Add New Report Template: Step 1 Template Information, Step 2 Section Template, Step 3 Design & Layout */
export class ReportTemplateWizard {
  readonly steps: Locator;
  readonly heading: Locator;
  readonly backButton: Locator;
  readonly cancelButton: Locator;
  readonly nextButton: Locator;
  // Step 1
  readonly nameInput: Locator;
  readonly company: CompanyMultiSelect;
  readonly duplicateNameError: Locator;
  readonly cancelDialog: ConfirmDialog;
  // Step 2
  readonly librarySearchInput: Locator;
  readonly library: Locator;
  readonly selected: Locator;
  readonly selectedTitle: Locator;
  // Step 3
  readonly reportNameLabel: Locator;
  readonly preview: Locator;
  readonly headerTextInput: Locator;
  readonly footerTextInput: Locator;
  readonly confirm: ConfirmDialog;

  constructor(private readonly page: Page) {
    const main = page.getByRole('main');
    this.steps = main.getByRole('list', { name: 'Report template steps' });
    this.heading = main.getByRole('heading', { level: 1 });
    this.backButton = main.getByRole('button', { name: 'Back', exact: true });
    this.cancelButton = main.getByRole('button', { name: 'Cancel', exact: true });
    this.nextButton = main.getByRole('button', { name: 'Next', exact: true });
    this.nameInput = main.getByRole('textbox', { name: 'Report Template Name' });
    this.company = new CompanyMultiSelect(page, main);
    this.duplicateNameError = main.getByText(REPORT_NAME_EXISTS);
    this.cancelDialog = new ConfirmDialog(page, /^(Discard Changes|Cancel)/, /^(Discard|Confirm|Leave)/);
    this.librarySearchInput = main.getByRole('textbox', { name: /^Search/ });
    this.library = main.getByRole('region', { name: 'Section Template Library' });
    this.selected = main.getByRole('region', { name: /^Selected Section Template/ });
    this.selectedTitle = main.getByText(/^Selected Section Template \(\d+\)$/);
    this.reportNameLabel = main.getByText(/^Report template name:/);
    this.preview = main.getByRole('region', { name: 'Preview' });
    this.headerTextInput = main.getByRole('textbox', { name: /^Header text/ });
    this.footerTextInput = main.getByRole('textbox', { name: /^Footer text/ });
    this.confirm = new ConfirmDialog(page, 'Add New Report Template?', 'Confirm');
  }

  step(name: 'Template Information' | 'Section Template' | 'Design & Layout') {
    return this.steps.getByRole('listitem').filter({ hasText: name });
  }

  tab(name: (typeof DESIGN_TABS)[number]) {
    return this.page.getByRole('tab', { name, exact: true });
  }

  libraryItem(sectionName: string) {
    return this.library.getByRole('checkbox', { name: sectionName, exact: true });
  }

  /** Picked sections in the order they will appear in the report */
  get selectedItems() {
    return this.selected.getByRole('listitem');
  }

  dragHandleOf(sectionName: string) {
    return this.selectedItems.filter({ hasText: sectionName }).getByRole('button', { name: /drag|reorder/i });
  }

  async fillInformation({ name, companies }: ReportTemplateForm) {
    if (name !== undefined) await this.nameInput.fill(name);
    if (companies !== undefined) await this.company.select(companies);
  }

  async pickSections(names: string[]) {
    for (const name of names) await this.libraryItem(name).check();
  }

  async searchLibrary(keyword: string) {
    await this.librarySearchInput.fill(keyword);
  }
}

/** Report Template Detail and its edit mode: the five design tabs, read only until Edit */
export class ReportTemplateDetailPage {
  readonly heading: Locator;
  readonly backButton: Locator;
  readonly editButton: Locator;
  readonly deleteButton: Locator;
  readonly unavailableSections: Locator;
  readonly updateSectionsButton: Locator;
  // Edit mode
  readonly nameInput: Locator;
  readonly company: CompanyMultiSelect;
  readonly discardButton: Locator;
  readonly saveButton: Locator;
  readonly duplicateNameError: Locator;
  readonly confirm: ConfirmDialog;
  readonly discardDialog: ConfirmDialog;

  constructor(private readonly page: Page) {
    const main = page.getByRole('main');
    this.heading = main.getByRole('heading', { level: 1 });
    this.backButton = main.getByRole('button', { name: 'Back', exact: true });
    this.editButton = main.getByRole('button', { name: 'Edit', exact: true });
    this.deleteButton = main.getByRole('button', { name: /^Delete/ });
    this.unavailableSections = main.getByText('Unavailable Section Templates', { exact: true });
    this.updateSectionsButton = main.getByRole('button', { name: 'Update', exact: true });
    this.nameInput = main.getByRole('textbox', { name: /^Report template name/i });
    this.company = new CompanyMultiSelect(page, main);
    this.discardButton = main.getByRole('button', { name: 'Discard', exact: true });
    this.saveButton = main.getByRole('button', { name: 'Save', exact: true });
    this.duplicateNameError = main.getByText(REPORT_NAME_EXISTS);
    this.confirm = new ConfirmDialog(page, 'Edit Report Template?', 'Save');
    this.discardDialog = new ConfirmDialog(page, 'Discard Changes?', 'Discard');
  }

  tab(name: (typeof DESIGN_TABS)[number]) {
    return this.page.getByRole('tab', { name, exact: true });
  }

  get keepEditingButton() {
    return this.discardDialog.root.getByRole('button', { name: 'Keep Editing', exact: true });
  }

  /** Save, then Save in "Edit Report Template?" */
  async saveAndConfirm() {
    await this.saveButton.click();
    await this.confirm.confirmButton.click();
  }
}
