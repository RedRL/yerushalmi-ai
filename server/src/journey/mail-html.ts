import { escapeHtml } from '../utils/html-escape';
import { formatDateTimeHeIl } from '../utils/datetime.util';
import {
  formatSongStyleDisplay,
  resolveSubtitlesKaraokeLabel,
  resolveSubtitlesLabel,
  resolveVideoFormatLabel,
  resolveVocalistLabel,
} from '../utils/inquiry-display.util';
import { couponDiscountPercent } from '../pricing/coupon.config';
import { eventKind } from './questions';

type Dir = 'rtl' | 'ltr';
type Field = [label: string, value: string];

export const clean = (value: unknown) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();

const hebrew = /[\u0590-\u05FF]/;
const font = 'font-family:Arial,Helvetica,sans-serif;';

const products: Record<string, [string, string]> = {
  song_only: ['שיר אישי', 'Personal song'],
  video_new_song: ['שיר וקליפ', 'Song and video'],
  video_existing_song: ['קליפ לשיר קיים', 'Video for an existing song'],
  premium: ['פרימיום', 'Premium'],
};
const occasions: Record<string, [string, string]> = {
  wedding: ['חתונה', 'Wedding'],
  birthday: ['יום הולדת', 'Birthday'],
  bar_mitzvah: ['בר מצווה', 'Bar Mitzvah'],
  bat_mitzvah: ['בת מצווה', 'Bat Mitzvah'],
  anniversary: ['יום נישואין', 'Anniversary'],
  just_because: ['סתם ככה, בלי סיבה מיוחדת', 'Just because, no special reason'],
  other: ['אחר', 'Other'],
};
const creators: Record<string, string> = {
  partner: 'בן או בת זוג',
  parents: 'הורים',
  children: 'ילדים',
  friends: 'חברים',
  family: 'משפחה',
  other: 'אחר',
};
const moods: Record<string, string> = {
  funny: 'מצחיק וקצבי',
  emotional: 'מרגש',
  party: 'מסיבה והרמות',
  mix: 'שילוב של צחוק ורגש',
};
const addresses: Record<string, string> = {
  male: 'לשון זכר',
  female: 'לשון נקבה',
  plural: 'לשון רבים',
};

function occasionLabel(value: unknown, en: boolean) {
  const raw = clean(value);
  const kind = eventKind(raw);
  const known = occasions[kind === 'other' ? raw : kind];
  return known ? known[en ? 1 : 0] : raw;
}

function dateLabel(value: unknown, en: boolean) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return clean(value);
  return date.toLocaleDateString(en ? 'en-GB' : 'he-IL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const money = (value: unknown) => '₪' + Number(value ?? 0).toLocaleString('en-US');

/** Direction helpers. Mail clients often drop html/body attributes, so every block repeats them. */
function bidi(dir: Dir) {
  const align = dir === 'rtl' ? 'right' : 'left';
  const mark = dir === 'rtl' ? '&rlm;' : '&lrm;';
  const attrs = (style = '', alignment = align) =>
    `dir="${dir}" align="${alignment}" style="direction:${dir};text-align:${alignment};${font}${style}"`;

  const ltr = (value: string) =>
    `<span dir="ltr" style="direction:ltr;unicode-bidi:isolate;">&lrm;${escapeHtml(value)}&lrm;</span>${mark}`;

  /** Escapes text and keeps numbers, ranges, addresses and links in left-to-right order. */
  const text = (value: string) => {
    if (dir === 'ltr') return escapeHtml(value);
    const token =
      /(https?:\/\/[^\s]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}|₪\d[\d,]*(?:\.\d+)?|#?\d+(?:[–\-:./]\d+)+%?|\d+%)/gi;
    return value
      .split(token)
      .map((part, i) => (i % 2 ? ltr(part) : escapeHtml(part)))
      .join('');
  };

  /** A user-entered value embedded in a sentence. */
  const inline = (value: string) => {
    const isHebrew = hebrew.test(value);
    if (dir === 'rtl' && !isHebrew) return ltr(value);
    if (dir === 'ltr' && isHebrew)
      return `<span dir="rtl" style="direction:rtl;unicode-bidi:isolate;">&rlm;${escapeHtml(value)}&rlm;</span>${mark}`;
    return text(value);
  };

  /** A standalone value, possibly spanning several lines. */
  const block = (value: string) =>
    value
      .split(/\r?\n/)
      .map((line) => {
        if (!line.trim()) return '<div style="height:8px;line-height:8px;font-size:0;">&nbsp;</div>';
        const lineDir: Dir = hebrew.test(line) ? 'rtl' : /[A-Za-z0-9]/.test(line) ? 'ltr' : dir;
        const content =
          lineDir === 'rtl' ? (dir === 'rtl' ? text(line) : escapeHtml(line)) + '&rlm;' : escapeHtml(line) + '&lrm;';
        return `<div dir="${lineDir}" align="${align}" style="direction:${lineDir};text-align:${align};overflow-wrap:anywhere;">${content}</div>`;
      })
      .join('');

  return { dir, align, mark, attrs, ltr, text, inline, block };
}
type Bidi = ReturnType<typeof bidi>;

function page(b: Bidi, title: string, background: string, card: string) {
  const lang = b.dir === 'rtl' ? 'he' : 'en';
  return `<!doctype html>
<html lang="${lang}" dir="${b.dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light" />
<title>${escapeHtml(title)}</title>
</head>
<body dir="${b.dir}" style="margin:0;padding:0;background:${background};${font}direction:${b.dir};-webkit-text-size-adjust:100%;">
<div dir="${b.dir}" lang="${lang}" style="direction:${b.dir};background:${background};">
<table role="presentation" dir="${b.dir}" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${background}" style="direction:${b.dir};background:${background};">
<tr><td dir="${b.dir}" align="center" style="direction:${b.dir};padding:28px 12px;">
${card}
</td></tr>
</table>
</div>
</body>
</html>`;
}

const table = (b: Bidi, style: string, rows: string) =>
  `<table role="presentation" dir="${b.dir}" width="100%" cellpadding="0" cellspacing="0" border="0" style="direction:${b.dir};width:100%;${style}">${rows}</table>`;

const box = (b: Bidi, background: string, border: string, padding: string, content: string, alignment = b.align) =>
  table(
    b,
    `background:${background};border:1px solid ${border};border-radius:12px;`,
    `<tr><td ${b.attrs(`padding:${padding};`, alignment)}>${content}</td></tr>`,
  );

const paragraph = (b: Bidi, html: string, style: string, alignment = b.align) =>
  `<p ${b.attrs(`margin:0;${style}`, alignment)}>${html}${b.mark}</p>`;

const button = (b: Bidi, href: string, label: string, background: string, centered = false) =>
  `<table role="presentation" dir="${b.dir}" cellpadding="0" cellspacing="0" border="0" ${centered ? 'align="center" ' : ''}style="direction:${b.dir};${centered ? 'margin:0 auto;' : ''}"><tr><td dir="${b.dir}" align="center" bgcolor="${background}" style="direction:${b.dir};background:${background};border-radius:10px;"><a href="${escapeHtml(href)}" dir="${b.dir}" style="direction:${b.dir};display:inline-block;padding:12px 24px;${font}font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(label)}</a></td></tr></table>`;

/* ---------- Staff layout, matching the original inquiry notification ---------- */

export function staffRows(fields: Field[]) {
  const b = bidi('rtl');
  return fields
    .filter(([, value]) => value)
    .map(
      ([label, value]) =>
        `<tr><td valign="top" width="36%" ${b.attrs('width:36%;padding:6px 8px;color:#8a8a99;font-size:13px;line-height:1.5;')}>${b.text(label)}</td><td valign="top" ${b.attrs('padding:6px 8px;color:#1a1a2e;font-size:14px;line-height:1.5;')}>${b.block(value)}</td></tr>`,
    )
    .join('');
}

function colorRow(label: string, value: string) {
  if (!/^#[0-9a-f]{6}$/i.test(value)) return '';
  const b = bidi('rtl');
  return `<tr><td valign="top" width="36%" ${b.attrs('width:36%;padding:6px 8px;color:#8a8a99;font-size:13px;')}>${b.text(label)}</td><td valign="top" ${b.attrs('padding:6px 8px;color:#1a1a2e;font-size:14px;')}><span style="display:inline-block;width:14px;height:14px;border-radius:999px;background:${value};border:1px solid #d0d0d8;vertical-align:middle;"></span>&nbsp;${b.ltr(value)}</td></tr>`;
}

export function staffTable(rows: string) {
  return rows ? table(bidi('rtl'), '', rows) : '';
}

export function staffNote(label: string, value: string) {
  if (!value) return '';
  const b = bidi('rtl');
  return `<div dir="rtl" style="direction:rtl;margin-top:12px;">
<div ${b.attrs('color:#8a8a99;font-size:13px;margin-bottom:6px;')}>${b.text(label)}</div>
${table(b, 'background:#f4f4f8;border-radius:8px;', `<tr><td ${b.attrs('padding:12px;color:#1a1a2e;font-size:14px;line-height:1.6;')}>${b.block(value)}</td></tr>`)}
</div>`;
}

export function staffSection(title: string, body: string) {
  if (!body.trim()) return '';
  const b = bidi('rtl');
  return `<h2 ${b.attrs('color:#1a1a2e;font-size:16px;margin:22px 0 8px;font-weight:bold;')}>${b.text(title)}</h2>${body}`;
}

export function staffCard(title: string, subtitle: string, content: string, receivedAt?: unknown) {
  const b = bidi('rtl');
  const when = receivedAt ? new Date(receivedAt as string) : undefined;
  const stamp =
    when && !Number.isNaN(when.getTime())
      ? paragraph(b, 'התקבל בתאריך ' + b.ltr(formatDateTimeHeIl(when)), 'color:#8a8a99;font-size:12px;margin-top:24px;')
      : '';
  return page(
    b,
    title,
    '#f4f4f8',
    table(
      b,
      'max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;',
      `<tr><td bgcolor="#141428" ${b.attrs('background:#141428;padding:20px 24px;border-radius:12px 12px 0 0;')}>
<div ${b.attrs('color:#ffffff;font-size:20px;font-weight:bold;')}>${b.ltr('YERUSHALMI.AI')}</div>
<div ${b.attrs('color:#b9b9d6;font-size:13px;margin-top:4px;')}>${b.text(subtitle)}</div>
</td></tr>
<tr><td bgcolor="#ffffff" ${b.attrs('background:#ffffff;padding:20px 24px;')}>${content}${stamp}</td></tr>`,
    ),
  );
}

const attributionFields: [string, string][] = [
  ['pagePath', 'עמוד הבקשה'],
  ['landingPath', 'עמוד נחיתה'],
  ['locale', 'שפה'],
  ['utmSource', 'utm source'],
  ['utmMedium', 'utm medium'],
  ['utmCampaign', 'utm campaign'],
  ['utmContent', 'utm content'],
  ['utmTerm', 'utm term'],
  ['gclid', 'gclid'],
  ['fbclid', 'fbclid'],
  ['wbraid', 'wbraid'],
  ['gbraid', 'gbraid'],
];

export function attributionSection(attribution: unknown) {
  if (!attribution || typeof attribution !== 'object') return '';
  const a = attribution as Record<string, unknown>;
  return staffSection('מקור ההגעה', staffTable(staffRows(attributionFields.map(([key, label]) => [label, clean(a[key])]))));
}

/* ---------- Questionnaire ---------- */

function questionnaire(data: Record<string, unknown> | undefined, product: string, occasion: string) {
  const d = data ?? {};
  const v = (key: string) => clean(d[key]);
  const kind = eventKind(occasion);
  const couple = kind === 'wedding' || kind === 'anniversary';
  const song = product !== 'video_existing_song';
  const video = product !== 'song_only';
  const partner1 = v('partner1Name');
  const partner2 = v('partner2Name');
  const person = v('personName');
  const people = v('people');
  const names: Field[] = couple && (partner1 || partner2)
    ? [['בן/בת זוג 1', partner1], ['בן/בת זוג 2', partner2]]
    : [['עבור', person || people]];
  const creator = v('creator');
  const genres = Array.isArray(d.genres) ? d.genres.map(clean).filter(Boolean) : [];
  const subtitles = v('subtitles');
  const captions = video && (subtitles === 'selected' || subtitles === 'full');
  const karaoke = v('karaoke');

  const project: Field[] = [
    ['שם הפרויקט', v('title')],
    ...names,
    ['מי מכין', creator === 'self' ? (couple ? 'בני הזוג עצמם' : 'לעצמו/ה') : (creators[creator] ?? creator)],
    ['קשר', v('relation')],
    ['הגייה', v('pronunciation')],
    ['גיל', v('age')],
    ['שנים יחד', v('yearsTogether')],
    ['פנייה בשיר', addresses[v('addressAs')] ?? v('addressAs')],
    ['כינויים, ביטויים ובדיחות', v('nicknames')],
    ['חיית מחמד', v('pet')],
    ['אנשים קרובים', v('familyCircle')],
    ['להזכיר', v('peopleToMention')],
    ['משפט או ביטוי אופייני', v('catchphrase')],
  ];
  const story: Field[] = [
    ['האירוע ומשמעותו', v('occasionWhy')],
    [couple ? `על ${partner1 || 'בן/בת הזוג הראשון/ה'}` : `על ${person || 'האדם'}`, v('about1')],
    [`על ${partner2 || 'בן/בת הזוג השני/ה'}`, v('about2')],
    ['מה אוהבים לעשות', v('passions')],
    ['איך הכירו', v('howMet')],
    ['הצעת נישואים', v('proposal')],
    ['החיים המשותפים', v('lifeTogether')],
    ['מה אוהבים זה אצל זה', v('loveAbout')],
    ['איך הם משלימים זה את זה', v('complement')],
    ['עבודה, לימודים ויום רגיל', v('dailyLife')],
    ['מה מיוחד השנה', v('thisYear')],
    ['מה השתנה לאורך השנים', v('yearsChanged')],
    ['בגרות בתקופה הזו', v('growingNow')],
    ['חלום או מה שחשוב עכשיו', v('dreams')],
    ['רגע בלתי נשכח', v('memorable')],
    ['רגע מהסיפור', v('songMoment')],
    ['הסיפור', v('story')],
    ['מסר או ברכה', v('wish')],
  ];
  const music: Field[] = song
    ? [
        ['סגנון', formatSongStyleDisplay(genres.join(','), v('customStyle')) ?? ''],
        ['קול', resolveVocalistLabel(v('voice') || undefined) ?? ''],
        ['אופי השיר', moods[v('mood')] ?? v('mood')],
        ['שפת השיר', v('songLanguage') === 'en' ? 'אנגלית' : v('songLanguage') === 'he' ? 'עברית' : ''],
      ]
    : [['שיר קיים', v('song')]];
  const clip: Field[] = video
    ? [
        ['פורמט', resolveVideoFormatLabel(v('format') || undefined) ?? ''],
        ['כתוביות', resolveSubtitlesLabel(subtitles || undefined) ?? ''],
        [
          'קריוקי',
          captions && karaoke
            ? (resolveSubtitlesKaraokeLabel(karaoke !== 'off', karaoke === 'surround' ? 'surround' : 'word') ?? '')
            : '',
        ],
      ]
    : [];
  const colors: Field[] = captions
    ? [
        ['צבע כתוביות', v('captionColor')],
        ['צבע מילה מודגשת', karaoke && karaoke !== 'off' ? v('highlightColor') : ''],
      ]
    : [];
  const notes: Field[] = [
    ['רעיונות לסצנות בפרימיום', v('sceneIdeas')],
    ['הערות ובקשות', v('instructions')],
  ];
  return { project, story, music, clip, colors, notes, rights: d.rights === true };
}

/* ---------- Journey messages ---------- */

export interface JourneyMail {
  kind: string;
  subject: string;
  project: Record<string, any>;
  limits: { min: number; range: string; max: number } | null;
  portal: string;
  archive: string;
  details?: Record<string, unknown>;
  photoCount?: number;
  arranged?: { filename?: unknown; id?: unknown; note?: unknown; contributor?: unknown; shared?: unknown }[];
  signInCode?: string;
}

function plain(lines: (string | false | null | undefined)[], dir: Dir) {
  return lines
    .filter((line): line is string => typeof line === 'string' && !!line)
    .flatMap((line) => line.split(/\r?\n/))
    .map((line) => (dir === 'rtl' && hebrew.test(line) ? '\u200F' + line + '\u200F' : line))
    .join('\n');
}

const isolate = (value: string) => '\u2066' + value + '\u2069';

export function journeyMail(m: JourneyMail) {
  return m.kind === 'customer' || m.kind === 'submitted' ? customerMail(m) : staffMail(m);
}

function customerMail(m: JourneyMail) {
  const p = m.project;
  const en = p.language === 'en';
  const b = bidi(en ? 'ltr' : 'rtl');
  const t = (he: string, english: string) => (en ? english : he);
  const submitted = m.kind === 'submitted';
  const q = m.limits;
  const premium = p.product === 'premium';
  const reference = clean(p.reference);
  const name = clean(p.name);
  const product = products[p.product]?.[en ? 1 : 0] ?? clean(p.product);
  const occasion = occasionLabel(p.occasion, en);
  const date = dateLabel(p.event_date, en);
  const coupon = clean(p.coupon);
  const description = clean(p.description);
  const site = m.portal.replace(/\/projects$/, '');

  const header = submitted ? t('אישור קבלת חומרים', 'Materials confirmation') : t('אישור קבלת בקשה', 'Inquiry confirmation');
  const heading = submitted ? t('החומרים התקבלו בהצלחה', 'Your materials were received') : t('הבקשה התקבלה בהצלחה', 'Your inquiry was received');
  const intro = submitted
    ? t(
        'קיבלנו את הפרטים והחומרים שלכם. נעבור עליהם ונחזור אליכם בהקדם האפשרי.',
        'We received your details and materials. We’ll review them and get back to you as soon as possible.',
      )
    : t(
        'קיבלנו את הבקשה שלכם. עכשיו אפשר להמשיך באזור האישי ולהשלים את פרטי הפרויקט.',
        'We received your inquiry. You can now continue in your personal area and complete your project details.',
      );
  const steps = submitted
    ? [
        t('נעבור על הפרטים והחומרים ששלחתם.', 'We’ll review the details and materials you sent.'),
        t('נחזור אליכם לאישור סופי ולתיאום.', 'We’ll contact you for final approval and coordination.'),
        t('לאחר האישור שלנו והתשלום המלא נתחיל בהפקה.', 'After our approval and full payment, production begins.'),
      ]
    : [
        q
          ? t('משלימים באזור האישי את פרטי הפרויקט ומעלים תמונות.', 'Complete your project details and upload photos in your personal area.')
          : t('מספרים באזור האישי את הסיפור ובוחרים את סגנון השיר.', 'Share your story and choose the song style in your personal area.'),
        t('שולחים לנו את הפרויקט לבדיקה ולאישור.', 'Send us the project for review and approval.'),
        t('לאחר האישור שלנו והתשלום המלא נתחיל בהפקה.', 'After our approval and full payment, production begins.'),
      ];
  const notice = submitted
    ? t(
        'הפרויקט ננעל לעריכה. נתחיל בהפקה רק אחרי אישור שלנו ותשלום מלא.',
        'Editing is now locked. Production starts only after our approval and full payment.',
      )
    : t(
        'שליחת הבקשה אינה מהווה תחילת עבודה בפועל, ולא בוצע כל תשלום בשלב זה.',
        'Sending an inquiry does not start production, and no payment has been made.',
      );
  const help = submitted
    ? t('לבקשת שינוי או לשאלות, השיבו למייל זה עם מספר הפנייה.', 'To request changes or ask a question, reply to this email with your reference number.')
    : t('לשאלות או לבקשות מיוחדות, השיבו למייל זה עם מספר הפנייה או ספרו לנו בשיחת הטלפון.', 'For questions or special requests, reply to this email with your reference number or mention them during our call.');
  const premiumNote = t(
    'את התמונות נשלב בעיקר בפזמונים. בבתי השיר ניצור עלילה בכיכובכם לפי מילות השיר.',
    'Your photos will appear mainly in the choruses. In the verses, we’ll create a story starring you based on the lyrics.',
  );
  const sharing = t(
    'אפשר להעלות תמונות בהדרגה ולשלוח למשפחה ולחברים קישור לאיסוף תמונות מתוך האזור האישי.',
    'You can upload photos over time and invite friends and family to contribute photos from your project.',
  );

  const summary: Field[] = [
    [t('סוג הפרויקט', 'Project type'), product],
    [t('אירוע', 'Occasion'), occasion],
    [t('מועד מסירה מבוקש', 'Requested delivery date'), date || t('תאריך גמיש', 'Flexible date')],
    [t('אורך הקליפ', 'Video length'), q ? t('כ־2–3 דקות', 'About 2–3 minutes') : ''],
    [t('קופון', 'Coupon'), coupon],
    [t('מחיר', 'Price'), money(p.estimate)],
  ];
  const section = (content: string, padding = '0 28px 24px') => `<tr><td ${b.attrs(`padding:${padding};`)}>${content}</td></tr>`;
  const h2 = (label: string) =>
    `<h2 ${b.attrs('margin:0 0 12px;font-size:16px;color:#101832;font-weight:bold;')}>${b.text(label)}</h2>`;
  const summaryRows = summary
    .filter(([, value]) => value)
    .map(
      ([label, value], i, all) => {
        const border = i < all.length - 1 ? 'border-bottom:1px solid #eef1f8;' : '';
        const last = i === all.length - 1;
        return `<tr><td valign="top" ${b.attrs(`padding:10px 0;${border}font-size:14px;color:#6b7280;`)}>${b.text(label)}</td><td valign="top" ${b.attrs(`padding:10px 0;${border}font-size:${last ? 16 : 14}px;color:#101832;font-weight:${last ? 'bold' : 'normal'};`, en ? 'right' : 'left')}>${b.inline(value)}</td></tr>`;
      },
    )
    .join('');
  const gap = en ? 'padding-right:12px;' : 'padding-left:12px;';
  const stepRows = steps
    .map(
      (step, i) =>
        `<tr><td width="28" valign="top" ${b.attrs(`width:28px;padding-top:10px;padding-bottom:10px;${gap}${i < steps.length - 1 ? 'border-bottom:1px solid #eef1f8;' : ''}font-size:14px;font-weight:bold;color:#6366f1;line-height:1.6;`)}>${i + 1}</td><td valign="top" ${b.attrs(`padding:10px 0;${i < steps.length - 1 ? 'border-bottom:1px solid #eef1f8;' : ''}font-size:15px;line-height:1.6;color:#374151;`)}>${b.text(step)}${b.mark}</td></tr>`,
    )
    .join('');
  const photoCell = (label: string, value: string) =>
    `<td width="33%" ${b.attrs('padding:12px 4px;', 'center')}><div ${b.attrs('font-size:20px;font-weight:bold;color:#1e1b4b;', 'center')}>${b.ltr(value)}</div><div ${b.attrs('margin-top:4px;font-size:13px;color:#6b7280;', 'center')}>${b.text(label)}</div></td>`;
  const photos =
    q && !submitted
      ? section(
          h2(t('כמה תמונות להעלות?', 'How many photos to upload?')) +
            table(
              b,
              'background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;',
              `<tr>${photoCell(t('מינימום', 'Minimum'), String(q.min))}${photoCell(t('מומלץ', 'Recommended'), q.range)}${photoCell(t('מקסימום', 'Maximum'), String(q.max))}</tr>`,
            ) +
            paragraph(b, b.text(sharing), 'margin-top:10px;font-size:14px;line-height:1.65;color:#4b5568;') +
            (premium ? paragraph(b, b.text(premiumNote), 'margin-top:8px;font-size:14px;line-height:1.65;color:#4b5568;') : ''),
        )
      : '';

  const rows = [
    `<tr><td bgcolor="#6366f1" style="height:4px;background:#6366f1;font-size:0;line-height:0;border-radius:16px 16px 0 0;">&nbsp;</td></tr>`,
    `<tr><td bgcolor="#0c1228" ${b.attrs('background:#0c1228;padding:28px 28px 24px;', 'center')}>
<div ${b.attrs('font-size:22px;font-weight:bold;letter-spacing:0.04em;color:#ffffff;', 'center')}>${b.ltr('YERUSHALMI.AI')}</div>
<div ${b.attrs('margin-top:8px;font-size:14px;color:#b4bdd4;', 'center')}>${b.text(header)}</div>
</td></tr>`,
    `<tr><td ${b.attrs('padding:32px 28px 8px;', 'center')}>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 20px;"><tr><td align="center" width="56" height="56" bgcolor="#ecfdf5" style="width:56px;height:56px;border-radius:28px;background:#ecfdf5;color:#059669;font-size:28px;line-height:56px;font-weight:bold;">&#10003;</td></tr></table>
<h1 ${b.attrs('margin:0 0 12px;font-size:22px;line-height:1.35;color:#101832;font-weight:bold;', 'center')}>${b.text(heading)}</h1>
${paragraph(b, `${t('שלום', 'Hello')} ${b.inline(name)},${b.mark}<br />${b.text(intro)}`, 'font-size:16px;line-height:1.7;color:#4b5568;', 'center')}
</td></tr>`,
    section(
      box(
        b,
        '#f5f3ff',
        '#ddd6fe',
        '18px 20px',
        `<div ${b.attrs('font-size:12px;font-weight:bold;letter-spacing:0.06em;color:#7c3aed;', 'center')}>${t('מספר הפנייה', 'REFERENCE NUMBER')}</div>
<div ${b.attrs("margin-top:8px;font-size:28px;line-height:1.2;font-weight:bold;letter-spacing:0.1em;color:#1e1b4b;font-family:Consolas,'Courier New',monospace;", 'center')}>${b.ltr(reference)}</div>
<div ${b.attrs('margin-top:6px;font-size:13px;color:#6b7280;', 'center')}>${t('שמרו מספר זה לכל התכתבות המשך', 'Keep this number for any follow-up')}</div>`,
        'center',
      ),
      '16px 28px 24px',
    ),
    submitted
      ? ''
      : `<tr><td ${b.attrs('padding:0 28px 28px;', 'center')}>${
          m.signInCode
            ? box(
                b,
                '#f5f3ff',
                '#ddd6fe',
                '18px 20px',
                `<div ${b.attrs('font-size:12px;font-weight:bold;letter-spacing:0.06em;color:#7c3aed;', 'center')}>${t('קוד לאזור האישי', 'PERSONAL AREA CODE')}</div>
<div ${b.attrs("margin-top:8px;font-size:32px;line-height:1.2;font-weight:bold;letter-spacing:0.16em;color:#1e1b4b;font-family:Consolas,'Courier New',monospace;", 'center')}>${b.ltr(m.signInCode)}</div>
<div ${b.attrs('margin-top:8px;font-size:13px;line-height:1.6;color:#6b7280;', 'center')}>${t('הזינו את הקוד בכניסה לאזור האישי. אם צריך, אפשר לבקש שם קוד חדש.', 'Enter this code to open your personal area. You can also request a new code there.')}</div>`,
                'center',
              ) + `<div style="height:18px;line-height:18px;">&nbsp;</div>`
            : ''
        }${button(b, m.portal, t('המשך להתאמה אישית', 'Personalize my project'), '#6366f1', true)}${paragraph(b, b.text(t('הכניסה לאזור האישי נעשית עם הקוד שבמייל הזה, או עם קוד חדש שאפשר לבקש באתר.', 'Sign in with the code in this email, or request a new code on the website.')), 'margin-top:10px;font-size:13px;line-height:1.6;color:#6b7280;', 'center')}</td></tr>`,
    section(h2(t('פרטי הפרויקט', 'Project details')) + table(b, '', summaryRows)),
    photos,
    description && !submitted
      ? section(
          h2(t('ההודעה ששלחתם', 'Your message')) +
            box(b, '#f8fafc', '#e5e7eb', '14px 16px', `<div ${b.attrs('font-size:14px;line-height:1.65;color:#374151;')}>${b.block(description)}</div>`),
        )
      : '',
    section(h2(t('מה קורה עכשיו?', 'What happens next?')) + table(b, '', stepRows)),
    section(
      box(
        b,
        '#fffbeb',
        '#fde68a',
        '14px 16px',
        `<div ${b.attrs('font-size:14px;line-height:1.65;color:#92400e;')}><strong style="display:block;margin-bottom:4px;">${t('שימו לב', 'Please note')}</strong>${b.text(notice)}${b.mark}</div>`,
      ),
    ),
    section(
      box(
        b,
        '#f8fafc',
        '#e5e7eb',
        '16px 18px',
        `<div ${b.attrs('font-size:14px;font-weight:bold;color:#101832;margin-bottom:8px;')}>${t('צריכים עזרה?', 'Need help?')}</div>${paragraph(b, b.text(help), 'font-size:14px;line-height:1.65;color:#4b5568;')}`,
      ),
    ),
    `<tr><td bgcolor="#fafbfd" ${b.attrs('padding:20px 28px 28px;border-top:1px solid #eef1f8;background:#fafbfd;border-radius:0 0 16px 16px;', 'center')}>
<a href="${escapeHtml(site)}" dir="ltr" style="direction:ltr;font-size:14px;font-weight:bold;color:#6366f1;text-decoration:none;">YERUSHALMI.AI</a>
<div ${b.attrs('margin-top:6px;font-size:13px;', 'center')}><a href="mailto:info@yerushalmi.ai" dir="ltr" style="direction:ltr;color:#6b7280;text-decoration:none;">info@yerushalmi.ai</a></div>
</td></tr>`,
  ].join('\n');

  const html = page(
    b,
    m.subject,
    '#eef1f8',
    table(b, 'max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4e8f2;', rows),
  );

  const text = plain(
    [
      `${t('שלום', 'Hello')} ${name},`,
      heading,
      intro,
      `${t('מספר הפנייה', 'Reference number')}: ${reference}`,
      `${t('סוג הפרויקט', 'Project type')}: ${product}`,
      occasion && `${t('אירוע', 'Occasion')}: ${occasion}`,
      `${t('מועד מסירה מבוקש', 'Requested delivery date')}: ${date || t('תאריך גמיש', 'Flexible date')}`,
      q && t(`אורך הקליפ כ־${isolate('2–3')} דקות`, 'Video length about 2–3 minutes'),
      coupon && `${t('קופון', 'Coupon')} ${coupon}`,
      `${t('מחיר', 'Price')} ₪${p.estimate}`,
      q && !submitted &&
        `${t('מומלץ להעלות תמונות בטווח', 'Recommended photo count')} ${isolate(q.range)} · ${t('מינימום', 'Minimum')} ${q.min} · ${t('מקסימום', 'Maximum')} ${q.max}`,
      q && !submitted && sharing,
      q && !submitted && premium && premiumNote,
      !submitted && description && `${t('ההודעה ששלחתם', 'Your message')}: ${description}`,
      t('מה קורה עכשיו?', 'What happens next?'),
      ...steps.map((step, i) => `${i + 1}. ${step}`),
      notice,
      help,
      !submitted && m.signInCode && `${t('קוד לאזור האישי', 'Personal area code')}: ${m.signInCode}`,
      !submitted && m.portal,
      'YERUSHALMI.AI',
      'info@yerushalmi.ai',
    ],
    b.dir,
  );
  return { html, text };
}

function staffMail(m: JourneyMail) {
  const p = m.project;
  const b = bidi('rtl');
  const ready = m.kind === 'ready';
  const q = m.limits;
  const reference = clean(p.reference);
  const name = clean(p.name);
  const phone = clean(p.phone);
  const email = clean(p.email);
  const product = products[p.product]?.[0] ?? clean(p.product);
  const occasion = occasionLabel(p.occasion, false);
  const date = dateLabel(p.event_date, false) || 'תאריך גמיש';
  const description = clean(p.description);
  const coupon = clean(p.coupon);
  const percent = coupon ? couponDiscountPercent(coupon) : 0;
  const couponText = coupon
    ? `הופעל קוד ${coupon}${percent ? ` (הנחה של ${percent}%)` : ''}. המחיר המוצג כבר כולל את ההנחה.`
    : 'לא הופעל קוד קופון.';
  const language = p.language === 'en' ? 'אנגלית' : 'עברית';
  const experience = p.experience === 'weddings' ? 'חתונות' : 'קליפים';
  const arranged = m.arranged ?? [];
  const form = ready ? questionnaire(m.details, p.product, clean(p.occasion)) : undefined;

  const contact: Field[] = [
    ['שם', name],
    ['טלפון', phone],
    ['אימייל', email],
    ['שפת הפנייה', language],
  ];
  const overview: Field[] = [
    ['מוצר', product],
    ['אתר', experience],
    ['סוג אירוע', occasion],
    ['מועד מסירה מבוקש', date],
    ['אורך הקליפ', q ? 'כ־2–3 דקות' : ''],
    ['כמות תמונות', q && !ready ? `מומלץ ${q.range}, מינימום ${q.min}, מקסימום ${q.max}` : ''],
  ];

  const order = arranged
    .map((photo, i) => {
      const note = clean(photo.note);
      const by = photo.shared ? clean(photo.contributor) : '';
      const extra = [note, by && `מאת ${by}`].filter(Boolean).join(' · ');
      return `<tr><td width="36" valign="top" ${b.attrs('width:36px;padding:4px 0 4px 8px;color:#1a1a2e;font-size:13px;font-weight:bold;')}>${i + 1}</td><td valign="top" ${b.attrs('padding:4px 0;color:#374151;font-size:13px;line-height:1.55;')}>${b.block(clean(photo.filename))}${extra ? `<div ${b.attrs('color:#8a8a99;font-size:12px;')}>${b.block(extra)}</div>` : ''}</td></tr>`;
    })
    .join('');
  const photos =
    ready && q
      ? staffSection(
          `תמונות שהתקבלו (${Number(m.photoCount ?? 0)})`,
          paragraph(
            b,
            arranged.length
              ? `סדר יחסי שבחר הלקוח. את שאר התמונות נסדר לפי בחירתנו. בקובץ ה־ZIP התמונות שבסדר נקראות ${b.ltr('Order')} עם מספר המיקום, ושאר התמונות נקראות ${b.ltr('Unordered')}.`
              : 'הלקוח לא בחר סדר לתמונות. הסדר לבחירתנו.',
            'color:#8a8a99;font-size:13px;line-height:1.5;margin-bottom:8px;',
          ) + staffTable(order),
        )
      : '';
  const download = m.archive
    ? table(b, '', `<tr><td ${b.attrs('padding:0 0 8px;')}>${button(b, m.archive, 'הורדת כל חומרי הפרויקט (ZIP)', '#6d28d9')}</td></tr>`)
    : '';

  const content = [
    table(
      b,
      'background:#f4f0ff;border:1px solid #ddd6fe;border-radius:8px;margin:0 0 16px;',
      `<tr><td ${b.attrs('padding:12px 14px;')}><div ${b.attrs('color:#7c3aed;font-size:12px;font-weight:bold;letter-spacing:0.06em;')}>מספר הפנייה</div><div ${b.attrs('color:#1a1a2e;font-size:22px;font-weight:bold;margin-top:4px;font-family:Consolas,Monaco,monospace;')}>${b.ltr(reference)}</div></td></tr>`,
    ),
    download,
    staffSection('פרטי לקוח', staffTable(staffRows(contact)) + staffNote('הודעה מהלקוח', description)),
    staffSection('סוג פרויקט', staffTable(staffRows(overview))),
    form && staffSection('פרטי הפרויקט', staffTable(staffRows(form.project))),
    form && staffSection('הסיפור', form.story.map(([label, value]) => staffNote(label, value)).join('')),
    form && staffSection('פרטי השיר', staffTable(staffRows(form.music))),
    form &&
      staffSection(
        'פרטי הקליפ',
        staffTable(staffRows(form.clip) + form.colors.map(([label, value]) => colorRow(label, value)).join('')),
      ),
    form && staffSection('בקשות נוספות', form.notes.map(([label, value]) => staffNote(label, value)).join('')),
    photos,
    staffSection('קופון', paragraph(b, b.text(couponText), 'color:#1a1a2e;font-size:14px;line-height:1.6;')),
    attributionSection(p.attribution),
    staffSection(
      'מחיר',
      staffTable(
        `<tr><td ${b.attrs('padding:10px 12px;color:#1a1a2e;font-size:15px;font-weight:bold;border-top:1px solid #eeeeee;')}>סה"כ</td><td ${b.attrs('padding:10px 12px;color:#1a1a2e;font-size:15px;font-weight:bold;border-top:1px solid #eeeeee;', 'left')}>${b.ltr(money(p.estimate))}</td></tr>`,
      ),
    ),
    form && staffSection('אישורים', staffTable(staffRows([['הרשאת שימוש בחומרים', form.rights ? 'כן' : 'לא']]))),
  ]
    .filter(Boolean)
    .join('\n');

  const html = staffCard(
    m.subject,
    ready ? 'הטופס הוגש והחומרים מוכנים לבדיקה' : 'פנייה חדשה מהאתר',
    content,
    ready ? (p.updated_at ?? p.created_at) : p.created_at,
  );

  const lines = (fields: Field[]) => fields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`);
  const text = plain(
    [
      m.subject,
      ...lines(contact),
      description && `הודעה מהלקוח: ${description}`,
      ...lines(overview),
      ...(form ? lines([...form.project, ...form.story, ...form.music, ...form.clip, ...form.colors, ...form.notes]) : []),
      ready && q && `תמונות שהתקבלו: ${Number(m.photoCount ?? 0)}`,
      ready && q && (arranged.length ? 'סדר יחסי שבחר הלקוח (שאר התמונות לבחירתנו)' : 'סדר התמונות לבחירתנו'),
      ...arranged.map((photo, i) =>
        [`${i + 1}. ${clean(photo.filename)}`, clean(photo.note), photo.shared ? clean(photo.contributor) : '', clean(photo.id)].filter(Boolean).join(' · '),
      ),
      couponText,
      `מחיר ₪${p.estimate}`,
      m.archive && `הורדת כל חומרי הפרויקט: ${m.archive}`,
    ],
    'rtl',
  );
  return { html, text };
}

export function signInMail(code: string, en = false) {
  const b = bidi(en ? 'ltr' : 'rtl');
  const t = (he: string, english: string) => (en ? english : he);
  const safe = /^\d{4}$/.test(code) ? code : '';
  const subject = t('קוד הכניסה לאזור האישי', 'Your personal area code');
  const html = page(
    b,
    subject,
    '#eef1f8',
    table(
      b,
      'max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4e8f2;',
      `<tr><td bgcolor="#6366f1" style="height:4px;background:#6366f1;font-size:0;line-height:0;border-radius:16px 16px 0 0;">&nbsp;</td></tr>
<tr><td bgcolor="#0c1228" ${b.attrs('background:#0c1228;padding:28px;', 'center')}><div ${b.attrs('font-size:22px;font-weight:bold;color:#ffffff;', 'center')}>${b.ltr('YERUSHALMI.AI')}</div></td></tr>
<tr><td ${b.attrs('padding:32px 28px;', 'center')}><h1 ${b.attrs('margin:0 0 16px;font-size:22px;color:#101832;', 'center')}>${b.text(subject)}</h1>
${box(b, '#f5f3ff', '#ddd6fe', '18px 20px', `<div ${b.attrs("font-size:32px;font-weight:bold;letter-spacing:0.16em;color:#1e1b4b;font-family:Consolas,'Courier New',monospace;", 'center')}>${b.ltr(safe)}</div>`, 'center')}
${paragraph(b, b.text(t('הזינו את הקוד באתר. אין לשתף אותו עם אחרים.', 'Enter this code on the website. Never share it with anyone.')), 'margin-top:16px;font-size:15px;line-height:1.7;color:#374151;', 'center')}</td></tr>`,
    ),
  );
  const text = plain(
    [subject, `${t('קוד הכניסה', 'Sign-in code')}: ${safe}`, t('הזינו את הקוד באתר.', 'Enter this code on the website.')],
    b.dir,
  );
  return { subject, html, text };
}
