import type { Download, Locator, Page } from '@playwright/test';
import { EmptyStateComponent } from '@pages/components/empty-state.component';
import { SelectFilter } from '@pages/components/select-filter.component';
import { PaginationComponent } from '@pages/components/pagination.component';
import { SidebarComponent } from '@pages/components/sidebar.component';
import { ToastComponent } from '@pages/components/toast.component';
import { bangkokYmd } from '@helpers/date';
import { openPage } from '@helpers/navigation';

export const LOG_COLUMNS = [
  'Date',
  'Email',
  'Name',
  'Company',
  'Role',
  'Activity',
  'Object',
  'Description',
] as const;
export type LogColumn = (typeof LOG_COLUMNS)[number];

/** Options of Select Activity: the sheet's list, named as in Figma ("Login", not "Log in") */
export const ACTIVITIES = [
  'Login',
  'Logout',
  'Access',
  'Search',
  'View',
  'Create',
  'Edit',
  'Delete',
  'Export',
  'Approve',
  'Reject',
  'Revision',
  'Submit',
] as const;
export type Activity = (typeof ACTIVITIES)[number];

/** Activities with no Object: picking one keeps Select Object disabled */
export const ACTIVITIES_WITHOUT_OBJECT: readonly Activity[] = ['Login', 'Logout'];

/** Objects the pages write; pages (Access, Search) are "… management", records are singular */
export type LogObject =
  | 'Company management'
  | 'User management'
  | 'Activity Log'
  | 'Company'
  | 'User'
  | 'Template'
  | 'Report & Section template - Section'
  | 'Section template'
  | 'Report & Section template - Report'
  | 'Report template';

export type LogQuery = {
  /** Who did it: the Email search type */
  email?: string;
  /** Who did it: the Name search type */
  name?: string;
  company?: string;
  activity?: Activity;
  object?: LogObject;
};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export class ActivityLogPage {
  readonly heading: Locator;
  readonly exportButton: Locator;
  readonly yearSelect: Locator;
  readonly dateRangePicker: Locator;
  readonly previousMonthButton: Locator;
  readonly nextMonthButton: Locator;
  readonly searchTypeSelect: Locator;
  readonly searchInput: Locator;
  readonly companyFilter: SelectFilter;
  readonly activityFilter: SelectFilter;
  readonly objectFilter: SelectFilter;
  /** Shown before any search or filter: the page loads no logs until then */
  readonly startState: { title: Locator; message: Locator };
  readonly emptyState: EmptyStateComponent;
  readonly table: Locator;
  readonly rows: Locator;
  readonly pagination: PaginationComponent;
  readonly sidebar: SidebarComponent;
  readonly toast: ToastComponent;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Activity Log', level: 1 });
    this.exportButton = page.getByRole('button', { name: 'Export (.csv)' });
    this.yearSelect = page.getByRole('button', { name: 'Year', exact: true });
    // A disabled button until a year is picked, then a read-only text box that opens the calendar
    this.dateRangePicker = page
      .getByRole('button', { name: 'Start Date - End Date' })
      .or(page.getByRole('textbox', { name: 'Start Date - End Date' }));
    // The calendar's arrows have no name or role of their own: data-nav is the only hook
    this.previousMonthButton = page.locator('[data-nav="prev"] button').first();
    this.nextMonthButton = page.locator('[data-nav="next"] button').last();
    this.searchTypeSelect = page.getByRole('button', { name: 'Search field', exact: true });
    this.searchInput = page.getByRole('textbox', { name: /^Search by (Name|Email)$/ });
    this.companyFilter = new SelectFilter(page, 'Select Company');
    this.activityFilter = new SelectFilter(page, 'Select Activity');
    this.objectFilter = new SelectFilter(page, 'Select Object');
    this.startState = {
      title: page.getByText('Search or filter to view activity', { exact: true }),
      // UAT wording; the sheet/Figma had "Enter an email or name, or select a filter, to load activity logs."
      message: page.getByText(
        'Select a year and a start and end date, then search or filter to load activity logs.',
      ),
    };
    this.emptyState = new EmptyStateComponent(page);
    this.table = page.getByRole('table');
    this.rows = this.table.getByRole('row').filter({ has: page.getByRole('cell') });
    this.pagination = new PaginationComponent(page);
    this.sidebar = new SidebarComponent(page);
    this.toast = new ToastComponent(page);
  }

  async goto() {
    // Verify on the real page: the route
    await openPage(this.page, '/dashboard/activity-log', this.yearSelect);
  }

  columnHeader(column: LogColumn) {
    // The sort button inside the header cell: clicking the cell itself may miss it
    return this.table.getByRole('button', { name: `Sort by ${column}`, exact: true });
  }

  /** Rows whose text has `text`, e.g. a company name or "Company name: A → B" in the Description */
  logRows(text: string | RegExp) {
    return this.rows.filter({ hasText: text });
  }

  cell(row: Locator, column: LogColumn) {
    return row.getByRole('cell').nth(LOG_COLUMNS.indexOf(column));
  }

  /** Texts of one column on the current page, top to bottom */
  async columnTexts(column: LogColumn) {
    const rows = await this.rows.all();
    return Promise.all(rows.map((row) => this.cell(row, column).innerText()));
  }

  option(name: string) {
    return this.page.getByRole('option', { name, exact: true });
  }

  /**
   * The calendar of one month: its header (data-calendar) has a month button and a year button, and its parent also
   * holds the day buttons. The calendar has no roles of its own, so data-calendar is the hook.
   */
  month(date: Date) {
    return this.page
      .locator('[data-calendar]')
      .filter({ has: this.page.getByRole('button', { name: MONTHS[date.getMonth()], exact: true }) })
      .filter({ has: this.page.getByRole('button', { name: String(date.getFullYear()), exact: true }) })
      .locator('..');
  }

  /**
   * A day in its month's calendar. Each calendar also shows the first days of the next month and the last days of the
   * previous one (greyed), so day 1-15 is the first cell with that number and day 16-31 the last.
   */
  day(date: Date) {
    const cells = this.month(date).getByRole('button', { name: String(date.getDate()), exact: true });
    return date.getDate() <= 15 ? cells.first() : cells.last();
  }

  async selectYear(year: string) {
    await this.yearSelect.click();
    await this.page
      .getByRole('listbox', { name: 'Year' })
      .getByRole('option', { name: year, exact: true })
      .click();
  }

  /** Both dates must be in the months the picker opens on (last month and this one, as seen on UAT) */
  async selectDateRange(from: Date, to: Date) {
    await this.dateRangePicker.click();
    await this.day(from).click();
    await this.day(to).click();
  }

  /** Clicks Next until it is disabled, which Figma says happens at the end of the selected year */
  async showLastMonthOfYear() {
    for (let i = 0; i < 12 && (await this.nextMonthButton.isEnabled()); i++)
      await this.nextMonthButton.click();
  }

  /**
   * The page loads no logs until a year and a date range are picked. Picks this year and the 1st of this month to
   * today (Bangkok), unless a year is already picked. Logs from before this month need their own range.
   */
  async selectDefaultPeriod() {
    if ((await this.yearSelect.innerText()).trim() !== 'Year') return;
    const ymd = bangkokYmd();
    const today = new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6)));
    await this.selectYear(String(today.getFullYear()));
    await this.selectDateRange(new Date(today.getFullYear(), today.getMonth(), 1), today);
    await this.page.keyboard.press('Escape');
  }

  async searchBy(type: 'Email' | 'Name', keyword: string) {
    await this.selectDefaultPeriod();
    await this.searchTypeSelect.click();
    await this.page
      .getByRole('listbox', { name: 'Search field' })
      .getByRole('option', { name: type })
      .click();
    await this.searchInput.fill(keyword);
  }

  /** Each search and filter loads the list as soon as it changes (no Search button) */
  async query({ email, name, company, activity, object }: LogQuery) {
    await this.selectDefaultPeriod();
    if (email !== undefined) await this.searchBy('Email', email);
    if (name !== undefined) await this.searchBy('Name', name);
    if (company !== undefined) await this.companyFilter.select(company);
    if (activity !== undefined) await this.activityFilter.select(activity);
    if (object !== undefined) await this.objectFilter.select(object);
  }

  /** Number of logs the current search shows, across all pages (0 = "Search not found") */
  async resultCount() {
    await this.rows.first().or(this.emptyState.title).waitFor();
    return (await this.emptyState.title.isVisible()) ? 0 : this.pagination.total();
  }

  /** Opens the page fresh, runs `query` and returns how many logs match */
  async count(query: LogQuery) {
    await this.goto();
    await this.query(query);
    return this.resultCount();
  }

  async exportCsv(): Promise<Download> {
    const download = this.page.waitForEvent('download');
    await this.exportButton.click();
    return download;
  }
}
