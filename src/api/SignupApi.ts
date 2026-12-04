import { randomUUID } from 'node:crypto';
import { APIRequestContext } from '@playwright/test';
import { SignupUser } from '../data/userFactory';
import { env } from '../config/env';
import { step } from '../utils/step';

export interface RegisteredUser extends SignupUser {
  userId: number;
  roomId: number;
  /**
   * The OTP screen for this account, with the one-time tokens it needs (…/email-verification/otp?email=…&token=…&otpToken=…).
   * The signup page navigates here after "Create account", so opening it puts the browser where a UI signup would.
   */
  verificationUrl: string;
}

/**
 * Test setup through the APIs the signup page itself calls, for tests whose subject comes after account creation.
 * Request bodies copied from the signup page's own requests on canary. Like the flows: actions, no assertions.
 *
 * Give it the page's request context (`page.request`): it shares the browser's cookie jar, so the session cookie
 * set here is the one the browser carries into the OTP screen and the onboarding after it.
 */
export class SignupApi {
  constructor(private readonly request: APIRequestContext) {}

  private readonly flowData = {
    registrationUrl: new URL(env.signupPath, env.baseUrl).href,
    funnelVariation: 'direct',
    roomType: 'privateRoom',
  };

  @step('Precondition: register {0.email} via API')
  async register(user: SignupUser): Promise<RegisteredUser> {
    await this.startSession();
    const response = await this.request.post(`${env.apiUrl}/v2/registration`, {
      headers: { origin: env.baseUrl },
      data: {
        userDetails: {
          email: user.email,
          nickname: user.nickname,
          password: user.password,
          customerInformation: { country: 'US', state: user.stateCode },
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
        flowData: this.flowData,
      },
    });
    if (response.status() !== 201) {
      throw new Error(`POST /v2/registration for ${user.email} returned ${response.status()}: ${await response.text()}`);
    }
    const body = await response.json();
    return { ...user, userId: body.userID, roomId: body.roomID, verificationUrl: body.redirectURL };
  }

  /**
   * What the OTP screen sends when the last digit is entered. `otpToken` comes from the account's verification URL.
   * Request body copied from the OTP screen's own request on canary.
   */
  @step('Precondition: verify {0.email} via API')
  async verifyEmail(user: RegisteredUser, code: string): Promise<void> {
    const otpToken = new URL(user.verificationUrl).searchParams.get('otpToken');
    const response = await this.request.post(`${env.apiUrl}/v2/auth/email-verification/otp`, {
      headers: { origin: env.baseUrl },
      data: { email: user.email, otpKey: code, otpToken },
    });
    if (!response.ok()) {
      throw new Error(`POST /v2/auth/email-verification/otp for ${user.email} returned ${response.status()}: ${await response.text()}`);
    }
  }

  /**
   * What the signup page does on load: opens a matching session, which sets the `_ts` cookie on .talkspace.com and
   * is sent with the registration. Done here so the browser holds the same session a UI signup leaves behind.
   * Not proven necessary: when added, canary was failing onboarding for UI signups too, so it couldn't be compared.
   */
  private async startSession() {
    const response = await this.request.post(`${env.matchApiUrl}/api/v3/dispatcher/entrypoint`, {
      headers: { origin: env.baseUrl },
      // distinctID is required (400 without it); the page sends its Mixpanel device id in this format.
      data: { attrLandingPage: { ...this.flowData, referrerUrl: '' }, attrMP: { distinctID: `$device:${randomUUID()}` } },
    });
    if (!response.ok()) {
      throw new Error(`POST /api/v3/dispatcher/entrypoint returned ${response.status()}: ${await response.text()}`);
    }
  }
}
