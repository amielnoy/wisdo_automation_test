import { Page } from '@playwright/test';
import { MeetProviderPage } from '../pages/MeetProviderPage';
import { IntakeStartPage } from '../pages/IntakeStartPage';
import { HomePage } from '../pages/HomePage';
import { Room } from '../api/SignupApi';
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
  readonly homePage: HomePage;

  constructor(private readonly page: Page) {
    this.meetProviderPage = new MeetProviderPage(page);
    this.intakeStartPage = new IntakeStartPage(page);
    this.homePage = new HomePage(page);
  }

  /** The POST that records the provider introduction as seen (observed on canary: 204). */
  static readonly MEET_PROVIDER_API = /\/v2\/clients\/\d+\/onboarding\/meet-provider$/;

  /** The GET the app sends after the login to load the user's rooms (observed on canary: 200, one matched room). */
  static readonly ROOMS_API = /\/v2\/clients\/\d+\/rooms$/;

  /**
   * Resolves with the rooms the app loads after the login, as it received them. Call it before the action that logs the
   * user in (entering the code): the request goes out during the redirects, before the home screen is reached.
   * Not a step: it only listens, and would stay open in the report over the steps that run meanwhile.
   */
  roomsLoaded(): Promise<Room[]> {
    return this.page
      .waitForResponse(
        (r) => r.request().method() === 'GET' && r.ok() && OnboardingFlow.ROOMS_API.test(new URL(r.url()).pathname),
        { timeout: POST_VERIFICATION_TIMEOUT },
      )
      .then(async (r) => (await r.json()).data);
  }

  @step('Wait for the home screen')
  async waitForHome() {
    await this.page.waitForURL(HomePage.URL, { timeout: POST_VERIFICATION_TIMEOUT });
  }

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
