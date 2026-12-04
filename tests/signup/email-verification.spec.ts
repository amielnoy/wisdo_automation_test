import * as allure from 'allure-js-commons';
import { test, expect } from '../../src/fixtures/test';
import { step } from '../../src/utils/step';
import { extractVerificationCode } from '../../src/utils/mailbox/Mailbox';
import { VerifyEmailPage } from '../../src/pages/VerifyEmailPage';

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

  // Stops at the home screen. Since 2026-12-04 canary has no onboarding for new accounts (GET /v3/clients/{id}/onboarding
  // → 404), so the provider introduction and the intake after it never open; see "Findings from the runs" in the README.
  // When canary serves them again, add back onboardingFlow.waitForMeetProvider() and closeMeetProvider() and check the
  // intake opens in the same room.
  test('11. a verified user is logged in to the app with a room matched to a provider', async ({ page, signupApi, emailVerificationFlow, onboardingFlow, newUser }) => {
    await allure.story('Full registration');
    // Test 10's worst case (registration + 60s inbox wait) plus the post-verification redirects.
    test.setTimeout(150_000);
    const since = new Date(Date.now() - 60_000); // tolerate clock skew between runner and mail server
    const { homePage } = onboardingFlow;

    const { verificationUrl, roomId } = await signupApi.register(newUser);
    await emailVerificationFlow.openVerificationScreen(verificationUrl);
    const email = await emailVerificationFlow.waitForVerificationEmail(newUser.email, since);
    const roomsLoaded = onboardingFlow.roomsLoaded();
    await emailVerificationFlow.verifyWithEmailedCode(email);
    const rooms = await roomsLoaded;
    await onboardingFlow.waitForHome();

    await step('Verify the user is logged in to the app', async () => {
      await expect(homePage.homeNav).toBeVisible();
      await expect(homePage.messagesNav).toBeVisible();
      await expect(homePage.accountButton).toBeVisible();
      await expect(emailVerificationFlow.verifyEmailPage.title).toBeHidden();
    });

    await step('Verify the room created at registration is matched to a provider', async () => {
      const room = rooms.find((r) => r.roomID === roomId);
      expect(room, `room ${roomId} among the rooms the app loaded`).toBeDefined();
      expect(room!.isMatched, 'room is matched').toBe(true);
      expect(room!.therapistID, 'provider id').toBeGreaterThan(0);
    });
  });
});
