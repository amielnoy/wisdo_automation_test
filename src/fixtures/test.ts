import { test as base, expect } from '@playwright/test';
import { AccountSetup, RegisteredUser, SignupApi } from '../api/SignupApi';
import { SignupFlow } from '../flows/SignupFlow';
import { EmailVerificationFlow } from '../flows/EmailVerificationFlow';
import { OnboardingFlow } from '../flows/OnboardingFlow';
import { LoginFlow } from '../flows/LoginFlow';
import { TwoFactorFlow } from '../flows/TwoFactorFlow';
import { GmailImapMailbox } from '../utils/mailbox/GmailImapMailbox';
import { Mailbox, extractVerificationCode } from '../utils/mailbox/Mailbox';
import { SignupUser, buildUser } from '../data/userFactory';
import { env } from '../config/env';

type Fixtures = {
  signupApi: SignupApi;
  signupFlow: SignupFlow;
  emailVerificationFlow: EmailVerificationFlow;
  onboardingFlow: OnboardingFlow;
  loginFlow: LoginFlow;
  twoFactorFlow: TwoFactorFlow;
  mailbox: Mailbox;
  newUser: SignupUser;
  registeredUser: RegisteredUser;
  onboardedUser: RegisteredUser;
  delayBetweenTests: void;
};

/**
 * Custom fixtures: tests ask for what they need by name and Playwright wires it up.
 * No `new SomePage(page)` boilerplate inside specs.
 */
export const test = base.extend<Fixtures>({
  /** Uses the page's request context so cookies set by the API calls are in the browser too. */
  signupApi: async ({ page }, use) => {
    await use(new SignupApi(page.request));
  },

  signupFlow: async ({ page }, use) => {
    await use(new SignupFlow(page));
  },

  mailbox: async ({}, use, testInfo) => {
    testInfo.skip(!env.gmailAppPassword, 'GMAIL_APP_PASSWORD not set — inbox checks skipped');
    await use(new GmailImapMailbox(env.baseEmail, env.gmailAppPassword!));
  },

  emailVerificationFlow: async ({ page, mailbox }, use) => {
    await use(new EmailVerificationFlow(page, mailbox));
  },

  onboardingFlow: async ({ page }, use) => {
    await use(new OnboardingFlow(page));
  },

  loginFlow: async ({ page }, use) => {
    await use(new LoginFlow(page));
  },

  twoFactorFlow: async ({ page, mailbox }, use) => {
    await use(new TwoFactorFlow(page, mailbox));
  },

  newUser: async ({}, use) => {
    await use(buildUser());
  },

  /**
   * An account registered via API in its own request context, not `page.request`: the browser must not get the
   * registration's session cookie, so it starts logged out, like a returning user's.
   */
  registeredUser: async ({ playwright, newUser }, use) => {
    const request = await playwright.request.newContext();
    try {
      await use(await new SignupApi(request).register(newUser));
    } finally {
      await request.dispose();
    }
  },

  /**
   * Like `registeredUser`, set up as far as canary allows: the email verified via API with the code from the real
   * inbox, the first login done, and the account checked to be complete (see `missingSetup`). The provider
   * introduction (meet-your-provider) is not done: since 2026-12-04 canary has no onboarding for new accounts
   * (GET /v3/clients/{id}/onboarding → 404, POST …/onboarding/meet-provider → 400).
   * Needs the mailbox, so tests that use it skip when GMAIL_APP_PASSWORD isn't set. The browser starts logged out.
   */
  onboardedUser: async ({ playwright, mailbox, newUser }, use) => {
    const since = new Date(Date.now() - 60_000); // tolerate clock skew between runner and mail server
    const request = await playwright.request.newContext();
    try {
      const api = new SignupApi(request);
      const user = await api.register(newUser);
      const email = await mailbox.waitForEmail({ to: user.email, since, subject: 'Verify your email address' });
      const loginUrl = await api.verifyEmail(user, extractVerificationCode(email));
      const setup = await api.getAccountSetup(user, await api.logInWithLink(loginUrl));
      const missing = missingSetup(user, setup);
      if (missing.length > 0) {
        throw new Error(`${user.email} is not fully set up: ${missing.join('; ')}\n${JSON.stringify(setup)}`);
      }
      await use(user);
    } finally {
      await request.dispose();
    }
  },

  /**
   * Demo aid: TEST_DELAY_MS pauses after each test. Depends on `page` so its teardown runs
   * before the page closes, leaving the final state on screen during the pause in headed runs.
   */
  delayBetweenTests: [
    async ({ page }, use) => {
      await use();
      if (env.testDelayMs > 0) await page.waitForTimeout(env.testDelayMs);
    },
    { auto: true },
  ],
});

/**
 * What a complete account must have before a test logs in with it. Returns one line per missing part, so a broken
 * precondition fails the setup with the reason instead of failing the test later on a screen that won't load.
 */
function missingSetup(user: RegisteredUser, setup: AccountSetup): string[] {
  const missing: string[] = [];
  if (setup.emailVerificationStatus !== 'verified') {
    missing.push(`email is "${setup.emailVerificationStatus}", not "verified"`);
  }
  // The room registration created, not just any room: a second room would mean the app re-created the account's room.
  const room = setup.rooms.find((r) => r.roomID === user.roomId);
  if (!room) missing.push(`room ${user.roomId} from the registration is not in the account's rooms`);
  else if (!room.isMatched || room.therapistID == null) missing.push(`room ${user.roomId} is not matched to a provider`);
  return missing;
}

export { expect };
