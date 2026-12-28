import { Resend } from 'resend';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { buildContactEmailHtml } from './contact-email-template';
import type { ContactMessageInput } from '../schemas/contact.schema';
export interface SendContactEmailResult {
  delivered: boolean;
  provider: 'resend' | 'dev-log';
}

const DEFAULT_CONTACT_RECIPIENT = 'harel.red@gmail.com';

function resolveContactRecipient(): string {
  return env.contactEmail.trim() || DEFAULT_CONTACT_RECIPIENT;
}

export async function sendContactMessageEmail(
  payload: ContactMessageInput,
  submittedAt: Date,
): Promise<SendContactEmailResult> {
  const html = buildContactEmailHtml(payload, submittedAt);
  const subject = `הודעה חדשה מ-${payload.name} | YERUSHALMI.AI`;
  const recipient = resolveContactRecipient();

  if (!env.isProduction || !env.isEmailConfigured) {
    logger.warn('Contact delivery disabled');
    return { delivered: false, provider: 'dev-log' };
  }

  try {
    const resend = new Resend(env.resendApiKey);
    await resend.emails.send({
      from: env.emailFrom,
      to: recipient,
      subject,
      html,
      replyTo: payload.email,
    });
    logger.info('Contact message email sent via Resend', { to: recipient });
    return { delivered: true, provider: 'resend' };
  } catch (error) {
    logger.error('Contact delivery failed');
    return { delivered: false, provider: 'dev-log' };
  }
}
