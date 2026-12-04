import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { step } from '../utils/step';

/**
 * /2fa/verify — "Please enter your verification code", shown when a verified account logs in from a new browser.
 * Six single-digit inputs; the screen submits itself after the last digit (observed on canary: "Continue" is not
 * needed). Selectors verified against the live DOM (data-qa attributes).
 */
export class TwoFactorVerifyPage extends BasePage {
  readonly path = '/2fa/verify';
  static readonly URL = /\/2fa\/verify/;

  readonly title: Locator;
  readonly codeInputs: Locator;
  readonly continueButton: Locator;
  readonly resendCodeButton: Locator;

  constructor(page: Page) {
    super(page);
    this.title = page.getByText('Please enter your verification code');
    this.codeInputs = page.locator('[data-qa^="verificationCodeInput"]');
    this.continueButton = page.getByTestId('2faVerifyContinueButton');
    this.resendCodeButton = page.getByTestId('2faVerifyResendCodeButton');
  }

  /** One digit per box; the last digit triggers submission. */
  @step('Enter login code {0}')
  async enterCode(code: string) {
    for (const [i, digit] of [...code].entries()) {
      await this.page.getByTestId(`verificationCodeInput${i}`).fill(digit);
    }
  }
}
