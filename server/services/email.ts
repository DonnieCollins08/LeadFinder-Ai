import { config } from '../config';
import { q } from '../db';

/** Sends transactional email. Without RESEND_API_KEY, emails are only written to the
 *  outbound_emails table (visible at /dev/mailbox in development). */
export async function sendEmail(to: string, subject: string, text: string) {
  const provider = config.resendApiKey ? 'resend' : 'dev-log';
  await q(`insert into outbound_emails (to_email, subject, body, provider) values ($1,$2,$3,$4)`, [to, subject, text, provider]);
  if (!config.resendApiKey) return;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: config.emailFrom, to: [to], subject, text }),
  });
  if (!r.ok) throw new Error(`email send failed: ${r.status}`);
}
