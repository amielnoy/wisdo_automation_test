import { Page } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { EmailLinkSentPage } from '../pages/EmailLinkSentPage';
import { step } from '../utils/step';

// The redirect after a successful login goes through the session setup; allow the same margin as the other flows.
const POST_LOGIN_TIMEOUT = 30_000;

/** Login journeys. Like the other flows: actions and waits, no assertions. */
export class LoginFlow {
  readonly loginPage: LoginPage;
  readonly emailLinkSentPage: EmailLinkSentPage;

  constructor(private readonly page: Page) {
    this.loginPage = new LoginPage(page);
    this.emailLinkSentPage = new EmailLinkSentPage(page);
  }

  /** The POST that checks the credentials (observed on canary: 200 when accepted, 401 when not). */
  static readonly AUTH_API = /\/v3\/2fa\/auth$/;

  @step('Open the login page')
  async openLogin() {
    await this.loginPage.open();
    await this.loginPage.heading.waitFor();
  }

  /**
   * Fills the form, clicks "Log in" and returns the status of the credentials check. The status shows that the click
   * really sent the credentials, so an error the test then sees is the answer to them.
   */
  @step('Log in as {0}')
  async logIn(email: string, password: string): Promise<number> {
    await this.loginPage.fillEmail(email);
    await this.loginPage.fillPassword(password);
    const auth = this.page.waitForResponse(
      (r) => r.request().method() === 'POST' && LoginFlow.AUTH_API.test(new URL(r.url()).pathname),
    );
    await this.loginPage.submit();
    return (await auth).status();
  }

  /** An account that hasn't verified its email is sent to link-based verification after logging in. */
  @step('Wait for the email verification screen')
  async waitForEmailVerification() {
    await this.page.waitForURL(EmailLinkSentPage.URL, { timeout: POST_LOGIN_TIMEOUT });
  }
}
