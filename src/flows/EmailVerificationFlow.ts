import { Page } from '@playwright/test';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';
import { Mailbox, ReceivedEmail, extractVerificationCode } from '../utils/mailbox/Mailbox';
import { attachEmail } from '../utils/mailbox/attachEmail';
import { step } from '../utils/step';

export class EmailVerificationFlow {
  readonly verifyEmailPage: VerifyEmailPage;

  constructor(
    page: Page,
    private readonly mailbox: Mailbox,
  ) {
    this.verifyEmailPage = new VerifyEmailPage(page);
  }

  /** Lands on the OTP screen of an account registered via API, where a UI signup would have left the browser. */
  @step('Open the OTP verification screen')
  async openVerificationScreen(verificationUrl: string) {
    await this.verifyEmailPage.goto(verificationUrl);
    await this.verifyEmailPage.codeInputs.first().waitFor();
  }

  @step('Wait for the verification email to {0}')
  async waitForVerificationEmail(to: string, since: Date): Promise<ReceivedEmail> {
    const email = await this.mailbox.waitForEmail({ to, since });
    await attachEmail('verification-email.txt', email);
    return email;
  }

  /** Reads the OTP from the email and types it into the verify screen, as the user would. Returns the code used. */
  @step('Verify the account with the emailed code')
  async verifyWithEmailedCode(email: ReceivedEmail): Promise<string> {
    const code = extractVerificationCode(email);
    await this.verifyEmailPage.enterCode(code);
    return code;
  }
}
