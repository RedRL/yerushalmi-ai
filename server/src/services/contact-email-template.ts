import {
  attributionSection,
  clean,
  staffCard,
  staffNote,
  staffRows,
  staffSection,
  staffTable,
} from '../journey/mail-html';
import type { ContactMessageInput } from '../schemas/contact.schema';

export function buildContactEmailHtml(payload: ContactMessageInput, submittedAt: Date): string {
  return staffCard(
    'הודעת יצירת קשר חדשה - YERUSHALMI.AI',
    'הודעת יצירת קשר חדשה',
    staffSection(
      'פרטי הפונה',
      staffTable(
        staffRows([
          ['שם', clean(payload.name)],
          ['טלפון', clean(payload.phone)],
          ['אימייל', clean(payload.email)],
        ]),
      ) + staffNote('הודעה', clean(payload.message)),
    ) + attributionSection(payload.attribution),
    submittedAt,
  );
}
