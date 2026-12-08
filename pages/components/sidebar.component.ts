import type { Locator, Page } from '@playwright/test';

export class SidebarComponent {
  /** The icon button next to the signed-in user at the foot of the sidebar (named in Thai: "ออกจากระบบ") */
  readonly logoutButton: Locator;

  constructor(private readonly page: Page) {
    this.logoutButton = page.getByRole('button', { name: 'ออกจากระบบ', exact: true });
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
    await this.logoutButton.click();
  }
}
