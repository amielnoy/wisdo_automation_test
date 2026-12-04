import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * /home — the logged-in app shell: side navigation and the Help/Account header.
 * Only the shell is modelled. On canary the content area of a new account can spin for a long time, and one nav
 * item is labelled "Schedule" on some runs and "Sessions" on others, so neither is a reliable sign of being logged in.
 */
export class HomePage extends BasePage {
  readonly path = '/home';
  static readonly URL = /\/home(?:[?#]|$)/;

  readonly homeNav: Locator;
  readonly messagesNav: Locator;
  readonly accountButton: Locator;

  constructor(page: Page) {
    super(page);
    this.homeNav = this.navButton('Home');
    this.messagesNav = this.navButton('Messages');
    this.accountButton = this.navButton('Account');
  }

  /**
   * Each button holds an icon and a <p> label. The icon's SVG title ("house", "message"…) is part of the button's
   * text and accessible name, so match the button that contains the exact label instead.
   */
  private navButton(label: string): Locator {
    return this.page.getByRole('button').filter({ has: this.page.getByText(label, { exact: true }) });
  }
}
