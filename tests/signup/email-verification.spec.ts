import * as allure from 'allure-js-commons';
import { test, expect } from '../../src/fixtures/test';
import { step } from '../../src/utils/step';
import { extractVerificationCode } from '../../src/utils/mailbox/Mailbox';
import { VerifyEmailPage } from '../../src/pages/VerifyEmailPage';
import { IntakeStartPage } from '../../src/pages/IntakeStartPage';

/**
 * Requires GMAIL_APP_PASSWORD. The `mailbox` fixture skips these tests otherwise,
 * so the suite stays green on machines without inbox access.
 */
test.describe('Signup — email verification', { tag: '@e2e' }, () => {
  // Registration (API, up to ~25s on canary) + inbox wait (up to 60s) + OTP entry must fit, so the mailbox's own
  // "No email arrived" error fires before Playwright's generic test timeout.
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async () => {
    await allure.epic('Signup');
    await allure.feature('Email verification');
    await allure.owner('amielnoy');
    await allure.severity(allure.Severity.BLOCKER);
  });

  test('9. a verification email with a 6-digit code is delivered to the new address', async ({ signupApi, emailVerificationFlow, newUser }) => {
    await allure.story('Verification email');
    const since = new Date(Date.now() - 60_000); // tolerate clock skew between runner and mail server

    await signupApi.register(newUser);
    const email = await emailVerificationFlow.waitForVerificationEmail(newUser.email, since);

    await step('Verify sender, subject, expiry notice and 6-digit code', async () => {
      expect(email.from).toContain('team@talkspace.com');
      expect(email.subject).toBe('Verify your email address');
      expect(email.text).toMatch(/expire after 10 minutes/i);
      expect(extractVerificationCode(email)).toMatch(/^\d{6}$/);
    });
  });

  test('10. entering the emailed code verifies the account', async ({ page, signupApi, emailVerificationFlow, newUser }) => {
    await allure.story('OTP verification');
    const since = new Date(Date.now() - 60_000);

    const { verificationUrl } = await signupApi.register(newUser);
    await emailVerificationFlow.openVerificationScreen(verificationUrl);
    const email = await emailVerificationFlow.waitForVerificationEmail(newUser.email, since);
    await emailVerificationFlow.verifyWithEmailedCode(email);

    await step('Verify the user leaves the OTP screen', async () => {
      await expect(page).not.toHaveURL(VerifyEmailPage.URL, { timeout: 30_000 });
      await expect(emailVerificationFlow.verifyEmailPage.title).toBeHidden();
    });
  });

  // fixme since 2026-12-04: canary has no onboarding for new accounts (GET /v3/clients/{id}/onboarding → 404), so
  // meet-your-provider never opens. See "Findings from the runs" in the README. Remove once canary serves it again.
  test.fixme('11. a verified user is logged in, gets a room and a provider, and reaches the intake', async ({ page, signupApi, emailVerificationFlow, onboardingFlow, newUser }) => {
    await allure.story('Full registration');
    // Test 10's worst case (registration + 60s inbox wait) plus the post-verification redirects and the intake.
    test.setTimeout(150_000);
    const since = new Date(Date.now() - 60_000); // tolerate clock skew between runner and mail server
    const { meetProviderPage, intakeStartPage } = onboardingFlow;

    const { verificationUrl } = await signupApi.register(newUser);
    await emailVerificationFlow.openVerificationScreen(verificationUrl);
    const email = await emailVerificationFlow.waitForVerificationEmail(newUser.email, since);
    await emailVerificationFlow.verifyWithEmailedCode(email);
    const roomId = await onboardingFlow.waitForMeetProvider();

    await step('Verify the user is logged in to a new room and introduced to a provider', async () => {
      expect(roomId, 'the app created a therapy room').toBeGreaterThan(0);
      await expect(meetProviderPage.title).toBeVisible();
      await expect(meetProviderPage.closeButton).toBeVisible();
    });

    const meetProviderStatus = await onboardingFlow.closeMeetProvider();

    await step('Verify the introduction is recorded and the intake starts in the same room', async () => {
      expect(meetProviderStatus, 'POST …/onboarding/meet-provider').toBe(204);
      expect(Number(IntakeStartPage.URL.exec(page.url())?.[1]), 'room id in the intake URL').toBe(roomId);
      await expect(intakeStartPage.stepIndicator).toBeVisible();
      await expect(intakeStartPage.title).toBeVisible();
      await expect(intakeStartPage.startIntakeButton).toBeEnabled();
    });
  });
});
