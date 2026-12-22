import { formatDateTimeHeIl } from '../utils/datetime.util';
import { escapeHtml } from '../utils/html-escape';
import type { ContactMessageInput } from '../schemas/contact.schema';

export function buildContactEmailHtml(payload: ContactMessageInput, submittedAt: Date): string {
  return `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.6; color: #111;">
      <h2>הודעת יצירת קשר חדשה · YERUSHALMI.AI</h2>
      <p><strong>שם:</strong> ${escapeHtml(payload.name)}</p>
      <p><strong>טלפון:</strong> ${escapeHtml(payload.phone)}</p>
      <p><strong>אימייל:</strong> ${escapeHtml(payload.email)}</p>
      <p><strong>הודעה:</strong></p>
      <p style="white-space: pre-wrap;">${escapeHtml(payload.message)}</p>
      ${
        payload.attribution
          ? `<hr />
      <p><strong>מקור ההגעה</strong></p>
      <p>עמוד: ${escapeHtml(payload.attribution.pagePath)}</p>
      ${payload.attribution.landingPath ? `<p>נחיתה: ${escapeHtml(payload.attribution.landingPath)}</p>` : ''}
      ${payload.attribution.locale ? `<p>שפה: ${escapeHtml(payload.attribution.locale)}</p>` : ''}
      ${payload.attribution.utmSource ? `<p>utm source: ${escapeHtml(payload.attribution.utmSource)}</p>` : ''}
      ${payload.attribution.utmMedium ? `<p>utm medium: ${escapeHtml(payload.attribution.utmMedium)}</p>` : ''}
      ${payload.attribution.utmCampaign ? `<p>utm campaign: ${escapeHtml(payload.attribution.utmCampaign)}</p>` : ''}
      ${payload.attribution.utmContent ? `<p>utm content: ${escapeHtml(payload.attribution.utmContent)}</p>` : ''}
      ${payload.attribution.utmTerm ? `<p>utm term: ${escapeHtml(payload.attribution.utmTerm)}</p>` : ''}
      ${payload.attribution.gclid ? `<p>gclid: ${escapeHtml(payload.attribution.gclid)}</p>` : ''}
      ${payload.attribution.fbclid ? `<p>fbclid: ${escapeHtml(payload.attribution.fbclid)}</p>` : ''}`
          : ''
      }
      <hr />
      <p style="font-size: 12px; color: #666;">נשלח בתאריך ${formatDateTimeHeIl(submittedAt)}</p>
    </div>
  `.trim();
}
