import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { step } from '../utils/step';

/**
 * /room/{roomId}/onboarding/meet-your-provider, the first screen after email verification.
 * Reached without any user action: the OTP logs the user in (/login#…tlt=…), the app creates the room,
 * then opens this screen. Observed on canary: signup/autoswitchpt always matches the provider "AutoSwitchPT".
 */
export class MeetProviderPage extends BasePage {
  readonly path = '/onboarding/meet-your-provider';
  /** Captures the room id, so tests can check the next screens stay in the same room. */
  static readonly URL = /\/room\/(\d+)\/onboarding\/meet-your-provider/;

  readonly title: Locator;
  readonly closeButton: Locator;

  constructor(page: Page) {
    super(page);
    // A <p>, not a heading; the regex sidesteps the curly apostrophe in "We’re".
    this.title = page.getByText(/thrilled to introduce you to your provider/);
    // The bottom "Close" button. The header's X button has the accessible name "close" but no text, so hasText skips it.
    this.closeButton = page.getByRole('button').filter({ hasText: /^Close$/ });
  }

  @step('Close the provider introduction')
  async close() {
    await this.closeButton.click();
  }
}
