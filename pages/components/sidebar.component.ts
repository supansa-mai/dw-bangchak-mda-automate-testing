import type { Locator, Page } from '@playwright/test';

export class SidebarComponent {
  /** The signed-in user's menu at the foot of the sidebar, which holds Logout */
  readonly userMenuButton: Locator;
  readonly logoutButton: Locator;

  constructor(private readonly page: Page) {
    // Verify on the real page: the user menu's accessible name and whether Logout is a menuitem or a button
    this.userMenuButton = page
      .getByRole('navigation')
      .getByRole('button', { name: /user menu|account|profile/i });
    this.logoutButton = page
      .getByRole('menuitem', { name: 'Logout' })
      .or(page.getByRole('button', { name: 'Logout', exact: true }));
  }

  /** Every menu link, section headings excluded */
  get menus() {
    return this.page.getByRole('navigation').getByRole('link');
  }

  menu(name: string) {
    return this.page.getByRole('navigation').getByRole('link', { name, exact: true });
  }

  async open(name: string) {
    await this.menu(name).click();
  }

  async logout() {
    await this.userMenuButton.click();
    await this.logoutButton.click();
  }
}
