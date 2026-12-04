import * as allure from 'allure-js-commons';
import { test, expect } from '../../src/fixtures/test';
import { step } from '../../src/utils/step';
import { uniqueEmail } from '../../src/data/userFactory';
import { env } from '../../src/config/env';
import { LoginPage } from '../../src/pages/LoginPage';

const WRONG_PASSWORD = 'Wr0ng!Passw0rd#2026';

test.describe('Login', () => {
  // Registration via API takes up to ~25s on canary, before the login itself.
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ loginFlow }) => {
    await allure.epic('Login');
    await allure.feature('Email and password');
    await allure.owner('amielnoy');
    await loginFlow.openLogin();
  });

  test('12. a registered user can log in, and an unverified account is sent to email verification', { tag: '@e2e' }, async ({ page, loginFlow, registeredUser }) => {
    await allure.story('Successful login');
    await allure.severity(allure.Severity.BLOCKER);

    const authStatus = await loginFlow.logIn(registeredUser.email, registeredUser.password);
    await loginFlow.waitForEmailVerification();

    await step('Verify the credentials are accepted and the user is asked to verify the email', async () => {
      const linkSent = loginFlow.emailLinkSentPage;
      expect(authStatus, 'POST /v3/2fa/auth').toBe(200);
      await expect(page).not.toHaveURL(LoginPage.URL);
      await expect(linkSent.sentToMessage(registeredUser.email)).toBeVisible();
      await expect(linkSent.resendEmailButton).toBeVisible();
    });
  });

  // Tests 13 and 14 expect the same status and copy, so the form doesn't reveal which emails have accounts.
  // Observed on canary: POST /v3/2fa/auth → 401, "Invalid email or password." in both cases.
  test('13. a wrong password is rejected with a generic error', { tag: '@e2e' }, async ({ page, loginFlow, registeredUser }) => {
    await allure.story('Rejected login');
    await allure.severity(allure.Severity.CRITICAL);

    const authStatus = await loginFlow.logIn(registeredUser.email, WRONG_PASSWORD);

    await step('Verify the login is refused without saying which field is wrong', async () => {
      expect(authStatus, 'POST /v3/2fa/auth').toBe(401);
      await expect(loginFlow.loginPage.error).toHaveText(LoginPage.INVALID_CREDENTIALS_ERROR);
      await expect(page).toHaveURL(LoginPage.URL);
    });
  });

  test('14. an email with no account gets the same error as a wrong password', async ({ page, loginFlow }) => {
    await allure.story('Rejected login');
    await allure.severity(allure.Severity.CRITICAL);

    const authStatus = await loginFlow.logIn(uniqueEmail(), env.password);

    await step('Verify the login is refused without revealing that the account does not exist', async () => {
      expect(authStatus, 'POST /v3/2fa/auth').toBe(401);
      await expect(loginFlow.loginPage.error).toHaveText(LoginPage.INVALID_CREDENTIALS_ERROR);
      await expect(page).toHaveURL(LoginPage.URL);
    });
  });

  test('15. a verified user logs in with the emailed login code and reaches the home screen', { tag: '@e2e' }, async ({ page, loginFlow, twoFactorFlow, onboardedUser }) => {
    await allure.story('Successful login');
    await allure.severity(allure.Severity.BLOCKER);
    // Registration (~25s) and two inbox waits (up to 60s each: signup code, then login code) plus the redirects.
    test.setTimeout(210_000);
    const { twoFactorVerifyPage, homePage } = twoFactorFlow;

    const since = new Date(Date.now() - 60_000); // tolerate clock skew; the subject filter skips the signup email
    const authStatus = await loginFlow.logIn(onboardedUser.email, onboardedUser.password);
    await twoFactorFlow.waitForChallenge();

    await step('Verify the password is accepted and a login code is asked for', async () => {
      expect(authStatus, 'POST /v3/2fa/auth').toBe(200);
      await expect(twoFactorVerifyPage.title).toBeVisible();
      await expect(twoFactorVerifyPage.codeInputs).toHaveCount(6);
    });

    const email = await twoFactorFlow.waitForLoginCodeEmail(onboardedUser.email, since);
    const verifyStatus = await twoFactorFlow.verifyWithEmailedCode(email);
    await twoFactorFlow.waitForHome();

    await step('Verify the code is accepted and the user is logged in to the app', async () => {
      expect(verifyStatus, 'POST /v3/2fa/verify').toBe(200);
      await expect(homePage.homeNav).toBeVisible();
      await expect(homePage.messagesNav).toBeVisible();
      await expect(homePage.accountButton).toBeVisible();
      await expect(page).not.toHaveURL(LoginPage.URL);
    });
  });
});
