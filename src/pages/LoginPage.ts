import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { step } from '../utils/step';

/** /login — "Log in to your account". Selectors verified against the live DOM (data-qa attributes). */
export class LoginPage extends BasePage {
  readonly path = '/login';
  static readonly URL = /\/login(?:[?#]|$)/;

  /** Observed on canary for a wrong password AND for an unknown email, so the copy doesn't reveal which emails have accounts. */
  static readonly INVALID_CREDENTIALS_ERROR = 'Invalid email or password.';

  readonly heading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly forgotPasswordLink: Locator;
  readonly signUpLink: Locator;
  /** The form-level error. The app renders it under the email field, whichever field is wrong. */
  readonly error: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Log in to your account' });
    this.emailInput = page.getByTestId('emailInput');
    this.passwordInput = page.getByTestId('loginPasswordInput');
    this.submitButton = page.getByTestId('signInButton');
    this.forgotPasswordLink = page.getByTestId('forgotPasswordLink');
    this.signUpLink = page.getByTestId('signUpLink');
    this.error = page.getByTestId('emailInput-error');
  }

  @step('Enter email "{0}"')
  async fillEmail(email: string) {
    await this.emailInput.fill(email);
  }

  @step('Enter password')
  async fillPassword(password: string) {
    await this.passwordInput.fill(password);
  }

  @step('Click "Log in"')
  async submit() {
    await this.submitButton.click();
  }
}
