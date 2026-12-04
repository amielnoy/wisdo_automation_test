import { Page } from '@playwright/test';
import { TwoFactorVerifyPage } from '../pages/TwoFactorVerifyPage';
import { HomePage } from '../pages/HomePage';
import { Mailbox, ReceivedEmail, extractVerificationCode } from '../utils/mailbox/Mailbox';
import { attachEmail } from '../utils/mailbox/attachEmail';
import { step } from '../utils/step';

// The 2FA screen and /home both come after a chain of redirects (/2fa/reminder, /login-success, /after-login…).
const REDIRECT_TIMEOUT = 30_000;

/**
 * The second login factor: a 6-digit code emailed to a verified account that logs in from a new browser.
 * Like the other flows: actions and waits, no assertions.
 */
export class TwoFactorFlow {
  readonly twoFactorVerifyPage: TwoFactorVerifyPage;
  readonly homePage: HomePage;

  constructor(
    private readonly page: Page,
    private readonly mailbox: Mailbox,
  ) {
    this.twoFactorVerifyPage = new TwoFactorVerifyPage(page);
    this.homePage = new HomePage(page);
  }

  /** Subject of the login-code email (observed on canary). */
  static readonly EMAIL_SUBJECT = 'One time login password';
  /** The POST the screen sends after the last digit (observed on canary: 200). */
  static readonly VERIFY_API = /\/v3\/2fa\/verify$/;

  @step('Wait for the login code screen')
  async waitForChallenge() {
    await this.page.waitForURL(TwoFactorVerifyPage.URL, { timeout: REDIRECT_TIMEOUT });
  }

  /**
   * Filtered by subject: the signup verification email reaches the same address seconds earlier, and a `since`
   * early enough to tolerate clock skew between the runner and the mail server would also match it.
   */
  @step('Wait for the login code email to {0}')
  async waitForLoginCodeEmail(to: string, since: Date): Promise<ReceivedEmail> {
    const email = await this.mailbox.waitForEmail({ to, since, subject: TwoFactorFlow.EMAIL_SUBJECT });
    await attachEmail('login-code-email.txt', email);
    return email;
  }

  /** Types the emailed code as the user would and returns the status of the request that checks it. */
  @step('Enter the emailed login code')
  async verifyWithEmailedCode(email: ReceivedEmail): Promise<number> {
    const verified = this.page.waitForResponse(
      (r) => r.request().method() === 'POST' && TwoFactorFlow.VERIFY_API.test(new URL(r.url()).pathname),
    );
    await this.twoFactorVerifyPage.enterCode(extractVerificationCode(email));
    return (await verified).status();
  }

  @step('Wait for the home screen')
  async waitForHome() {
    await this.page.waitForURL(HomePage.URL, { timeout: REDIRECT_TIMEOUT });
  }
}
