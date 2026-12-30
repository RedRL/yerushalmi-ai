import { expect, it } from 'vitest';
import { journeyMail } from './mail-html';
import { buildContactEmailHtml } from '../services/contact-email-template';

const project = {
  reference: 10003,
  name: 'Dana',
  phone: '+972 50-123-4567',
  email: 'dana@example.test',
  language: 'he',
  experience: 'weddings',
  product: 'premium',
  occasion: 'wedding',
  event_date: new Date(2027, 2, 14),
  description: 'נשמח לשיר מרגש.\nSecond line.',
  estimate: 1380,
  created_at: new Date('2026-12-29T10:00:00Z'),
};
const base = {
  subject: 'קיבלנו את הבקשה #10003',
  project,
  limits: { min: 30, range: '35–45', max: 50 },
  portal: 'https://example.test/weddings/projects',
  archive: '',
};

it('keeps every Hebrew text block right-to-left and isolates left-to-right values', () => {
  for (const kind of ['customer', 'submitted', 'business', 'ready']) {
    const { html, text } = journeyMail({ ...base, kind });
    expect(html).toContain('<html lang="he" dir="rtl">');
    for (const tag of html.match(/<(p|h1|h2)\b[^>]*>/g) ?? []) {
      expect(tag).toContain('dir="rtl"');
      expect(tag).toContain('direction:rtl');
    }
    expect(html).toContain('&lrm;₪1,380&lrm;');
    expect(html).toContain('14 במרץ 2027');
    expect(text.split('\n').filter((line) => /[\u05D0-\u05EA]/.test(line)).every((line) => line.startsWith('\u200F'))).toBe(true);
  }
  const customer = journeyMail({ ...base, kind: 'customer' }).html;
  expect(customer).toContain('&lrm;Dana&lrm;');
  const withCode = journeyMail({ ...base, kind: 'customer', signInCode: '0421' });
  expect(withCode.html).toContain('0421');
  expect(withCode.text).toContain('0421');
  expect(journeyMail({ ...base, kind: 'submitted', signInCode: '0421' }).html).not.toContain('0421');
  expect(customer).toContain('&lrm;35–45&lrm;');
  expect(customer).toMatch(/<div dir="ltr"[^>]*>Second line\.&lrm;<\/div>/);
});

it('presents the questionnaire with readable labels and no duplicate names', () => {
  const { html, text } = journeyMail({
    ...base,
    kind: 'ready',
    photoCount: 31,
    arranged: [{ filename: 'a.jpg', id: 'x', note: 'מהחתונה', contributor: 'רון', shared: true }],
    details: {
      creator: 'self',
      people: 'דנה & יוסי',
      partner1Name: 'דנה',
      partner2Name: 'יוסי',
      about1: 'שמחה',
      mood: 'emotional',
      voice: 'female',
      genres: ['פופ', 'אחר'],
      customStyle: 'ג׳אז',
      format: 'landscape',
      subtitles: 'full',
      karaoke: 'word',
      captionColor: '#ffffff',
      highlightColor: '#ffcc00',
      songLanguage: 'he',
      rights: true,
    },
  });
  expect(text).toContain('אופי השיר: מרגש');
  expect(text).toContain('קול: זמרת');
  expect(text).toContain('סגנון: פופ, ג׳אז');
  expect(text).toContain('פורמט: 16:9 (לרוחב)');
  expect(text).toContain('על דנה: שמחה');
  expect(text).not.toContain('דנה & יוסי');
  expect(html).toContain('background:#ffcc00');
  expect(html).toContain('מאת רון');
  expect(html).toContain('תמונות שהתקבלו (31)');
});

it('omits video details from a song-only project', () => {
  const { text } = journeyMail({
    ...base,
    kind: 'ready',
    limits: null,
    project: { ...project, product: 'song_only', occasion: 'יום גיוס' },
    details: { personName: 'נועה', format: 'landscape', subtitles: 'full', addressAs: 'female' },
  });
  expect(text).toContain('סוג אירוע: יום גיוס');
  expect(text).toContain('פנייה בשיר: לשון נקבה');
  expect(text).not.toMatch(/פורמט|כתוביות|תמונות/);
});

it('formats contact messages in the staff layout', () => {
  const html = buildContactEmailHtml(
    { name: 'נועה', phone: '0501234567', email: 'noa@example.test', message: '<b>שלום</b>' } as never,
    new Date('2026-12-29T10:00:00Z'),
  );
  expect(html).toContain('dir="rtl"');
  expect(html).toContain('&lt;b&gt;שלום&lt;/b&gt;');
  expect(html).toContain('noa@example.test');
});
