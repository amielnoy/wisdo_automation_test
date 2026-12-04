import { test } from '@playwright/test';
import { ReceivedEmail } from './Mailbox';

/**
 * Attaches an email to the report as evidence. The report is published publicly, so it is plain text with links
 * removed (tracking/unsubscribe URLs can carry per-account tokens). Codes stay: they are one-time and expire.
 */
export async function attachEmail(name: string, email: ReceivedEmail) {
  const body = email.text.replace(/https?:\/\/\S+/g, '[link removed]');
  await test.info().attach(name, {
    body: `From: ${email.from}\nTo: ${email.to}\nSubject: ${email.subject}\nDate: ${email.date.toISOString()}\n\n${body}`,
    contentType: 'text/plain',
  });
}
