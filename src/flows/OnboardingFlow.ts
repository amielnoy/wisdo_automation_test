import { Page } from '@playwright/test';
import { MeetProviderPage } from '../pages/MeetProviderPage';
import { IntakeStartPage } from '../pages/IntakeStartPage';
import { step } from '../utils/step';

// After the OTP the app chains ~10 redirects (token login, /home, room creation) before meet-your-provider.
const POST_VERIFICATION_TIMEOUT = 30_000;

/**
 * What a newly verified user goes through before the intake. Like the other flows: actions and waits,
 * no assertions.
 */
export class OnboardingFlow {
  readonly meetProviderPage: MeetProviderPage;
  readonly intakeStartPage: IntakeStartPage;

  constructor(private readonly page: Page) {
    this.meetProviderPage = new MeetProviderPage(page);
    this.intakeStartPage = new IntakeStartPage(page);
  }

  /** The POST that records the provider introduction as seen (observed on canary: 204). */
  static readonly MEET_PROVIDER_API = /\/v2\/clients\/\d+\/onboarding\/meet-provider$/;

  /** Waits for the provider introduction and returns the id of the room the app created. */
  @step('Wait for the provider introduction')
  async waitForMeetProvider(): Promise<number> {
    await this.page.waitForURL(MeetProviderPage.URL, { timeout: POST_VERIFICATION_TIMEOUT });
    return Number(MeetProviderPage.URL.exec(this.page.url())![1]);
  }

  /** Closes the introduction and returns the status of the request that records it. */
  @step('Close the provider introduction and continue to the intake')
  async closeMeetProvider(): Promise<number> {
    const recorded = this.page.waitForResponse(
      (r) => r.request().method() === 'POST' && OnboardingFlow.MEET_PROVIDER_API.test(new URL(r.url()).pathname),
    );
    await this.meetProviderPage.close();
    const status = (await recorded).status();
    await this.page.waitForURL(IntakeStartPage.URL, { timeout: POST_VERIFICATION_TIMEOUT });
    return status;
  }
}
