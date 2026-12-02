import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { step } from '../utils/step';

/**
 * /room/{roomId}/onboarding/mental-health/source/onboarding, the intake's start screen ("step 1 of 10"),
 * shown after the provider introduction is closed. Registration is complete at this point; the intake is
 * onboarding (personal and safety details, then preferences).
 */
export class IntakeStartPage extends BasePage {
  readonly path = '/onboarding/mental-health/source/onboarding';
  /** Captures the room id. */
  static readonly URL = /\/room\/(\d+)\/onboarding\/mental-health/;

  readonly stepIndicator: Locator;
  readonly title: Locator;
  readonly startIntakeButton: Locator;

  constructor(page: Page) {
    super(page);
    // The page's <main> is labelled with the step counter.
    this.stepIndicator = page.getByRole('main', { name: 'step 1 of 10' });
    this.title = page.getByText(/prepare for your first session/);
    this.startIntakeButton = page.getByRole('button', { name: 'Start intake' });
  }

  @step('Click "Start intake"')
  async startIntake() {
    await this.startIntakeButton.click();
  }
}
