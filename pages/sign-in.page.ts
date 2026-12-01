import type { Page } from '@playwright/test';
import type { Role } from '@config/auth';
import { MicrosoftLoginPage } from '@pages/microsoft-login.page';

export class SignInPage {
  readonly logo;
  readonly title;
  readonly signInWithMicrosoftButton;

  constructor(private readonly page: Page) {
    this.logo = page.getByRole('img', { name: /bangchak/i });
    this.title = page.getByText('Report Generator', { exact: true });
    this.signInWithMicrosoftButton = page.getByRole('button', { name: 'Sign in with Microsoft' });
  }

  async goto() {
    await this.page.goto('/');
  }

  async startMicrosoftSignIn() {
    await this.signInWithMicrosoftButton.click();
  }

  /** The whole sign-in, from this page through Microsoft; with MANUAL_LOGIN=1 the tester finishes it */
  async signInWithMicrosoft(role: Role) {
    await this.goto();
    await this.startMicrosoftSignIn();
    await new MicrosoftLoginPage(this.page).signInAs(role);
  }
}
