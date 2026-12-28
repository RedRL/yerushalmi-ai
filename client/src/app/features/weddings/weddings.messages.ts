

import { l10n } from '../../core/i18n/locale.types';
import type { HomeProcessStepMessage } from '../home/home.messages';

/**
 * Bilingual marketing + wedding-configurator copy for `/weddings`.
 * Transparency copy is shared with the clips page via HOME_MESSAGES.creation.
 * Process, pricing, and hero stay wedding-specific.
 */

export const WEDDINGS_MESSAGES = {
  hero: {
    bannerAlt: l10n(
      'YERUSHALMI.AI — קליפ מוזיקלי להקרנה בחתונה שלכם',
      'YERUSHALMI.AI — a musical clip to screen at your wedding',
    ),
    scrollAria: l10n('גלילה לתוכן הבא', 'Scroll to next section'),
    scrollLabel: l10n('גללו מטה', 'Scroll down'),
    kicker: l10n('קליפי חתונה אישיים · YERUSHALMI.AI', 'Personal wedding clips · YERUSHALMI.AI'),
    headlineLine1: l10n('הסיפור שלכם', 'Your story'),
    headlineLine2: l10n('הופך לקליפ', 'becomes a clip'),
    headlineAccent: l10n('לחתונה שלא שוכחים', 'for a wedding you never forget'),
    subtitle: l10n(
      'קליפ מוזיקלי אישי שנבנה מהתמונות ומהסיפור שלכם — מוקרן באולם החתונה אחרי החופה, ונשאר איתכם כמזכרת לכל החיים.',
      'A personal music video built from your photos and story — screened at the wedding hall after the ceremony, and kept as a lifelong keepsake.',
    ),
    ctaPrimary: l10n('בנו את הקליפ שלכם', 'Build your clip'),
    ctaSecondary: l10n('צפו בדוגמה', 'Watch an example'),
    crossLink: l10n(
      'יום הולדת, בר/בת מצווה או אירוע אחר? עברו לדף הקליפים',
      'Birthday, bar/bat mitzvah, or another event? Go to the clips page',
    ),
  },

  demo: {
    eyebrow: l10n('דוגמה', 'Example'),
    heading: l10n('סרטון לדוגמה', 'Example video'),
    subtitle: l10n(
      'בייבילישס הוא קליפ פרימיום עם סצנות עלילתיות חדשות. בקליפ רגיל אנחנו מנפישים ועורכים את התמונות שלכם.',
      'Babylicious is a Premium story with new scenes. Standard videos animate and edit your own photos.',
    ),
    label: l10n('סרטון דוגמה', 'Example video'),
    videoTitleHe: l10n('בייבילישס — דוגמת קליפ חתונה', 'Babylicious — wedding clip example'),
    videoTitleEn: l10n('Babylicious — wedding clip example', 'Babylicious — wedding clip example'),
    languageNote: l10n(
      'כדי לצפות בגרסה האנגלית של הסרטון, החליפו את שפת הדף לאנגלית.',
      'To watch the Hebrew version of the video, switch the page language to Hebrew.',
    ),
    packageBadge: l10n('פרימיום', 'Premium'),
    packageBadgeAria: l10n(
      'פרימיום — קליפ עלילתי',
      'Premium storytelling video',
    ),
    summaryLink: l10n(
      'לצפייה בסיכום הבקשה שהוגשה לקליפ הזה',
      'View the project submission summary for this clip',
    ),
    summaryDialog: {
      title: l10n('סיכום בקשת הפרויקט — בייבילישס', 'Project submission summary — Babylicious'),
      intro: l10n(
        'דוגמה לפרטי הפקה שהושלמו אחרי הפנייה.',
        'Example of production details added after inquiry.',
      ),
      close: l10n('סגירת החלון', 'Close dialog'),
      sections: [
        {
          id: 'product',
          title: l10n('סוג הפרויקט', 'Project type'),
          rows: [
            {
              label: l10n('חבילה', 'Package'),
              value: l10n('פרימיום — קליפ עלילתי לחתונה', 'Premium wedding film'),
            },
          ],
        },
        {
          id: 'story',
          title: l10n('הסיפור', 'The story'),
          rows: [
            { label: l10n('עבור', 'For'), value: l10n('פז והראל', 'Paz and Harel') },
            { label: l10n('אירוע', 'Occasion'), value: l10n('חתונה', 'Wedding') },
            { label: l10n('מי מכין את הקליפ', 'Who is preparing the clip'), value: l10n('אנחנו בני הזוג', 'We are the couple') },
            {
              label: l10n('מה הכי מאפיין כל אחד מכם', 'What best describes each of you'),
              value: l10n(
                'הראל: קצת מופנם, ג׳ינג׳י, אוהב לישון ומאוד אוהב מוזיקה וליצור. פז: חברותית, דברנית, תמיד מוקפת חברים ויש לה סיפור לכל סיטואציה. אוהבת מוזיקה וגם מעשנת — אפשר לצחוק איתנו על זה.',
                'Harel: a bit introverted, ginger, loves sleeping and really loves music and creating. Paz: social, talkative, always surrounded by friends and has a story for every situation. Loves music and also smokes — you can joke with us about that.',
              ),
            },
            {
              label: l10n('איך הכרתם', 'How did you meet'),
              value: l10n(
                'הכרנו בבאמבל אחרי תקופה של דייטים. פז יצאה לשלושה דייטים בשבוע.',
                'We met on Bumble after a period of dating. Paz was going on three dates a week.',
              ),
            },
            {
              label: l10n('מה הכי ״אתם״ בחיים המשותפים', "What feels most 'you' together"),
              value: l10n(
                'גרים בדירת חדר ברמת גן עם סנאפי הכלב שלנו. אוהבים להרכיב לגו, לצאת להופעות ולבלות יחד. יש בינינו הבדלים באופי, וזה חלק מהחיבור שלנו.',
                'We live in a one-room apartment in Ramat Gan with our dog Snafi. We love building Lego, going to concerts and hanging out together. We have differences in personality, and that is part of our connection.',
              ),
            },
            {
              label: l10n('כינויי חיבה', 'Pet names'),
              value: l10n('בייבילישס', 'Babylicious'),
            },
            {
              label: l10n('חיית מחמד', 'Pet'),
              value: l10n('סנאפי — הכלב שלנו', 'Snafi — our dog'),
            },
            {
              label: l10n('סיפור שחייב להיכנס', 'Story that must be included'),
              value: l10n(
                'הצעת הנישואים: הראל הציע בטיסה חזרה מפריז. היו מסביב ילדים בוכים ובלגן, אז זה יצא פחות רומנטי ממה שתכנן. פז אמרה כן, ואחר כך הייתה גם הצעה נוספת ומושקעת בשפיים. נשמח שהסיפור ייכנס לשיר עם הומור.',
                'The proposal: Harel proposed on the flight back from Paris. There were crying kids and chaos around, so it was less romantic than planned. Paz said yes, and later there was another more elaborate proposal in Shefayim. We would love this story in the song with humor.',
              ),
            },
            {
              label: l10n('הערות נוספות', 'Additional notes'),
              value: l10n(
                'אפשר לצחוק עלינו בחיבה. נרצה איזון בין ההומור לבין האהבה והקשר בינינו.',
                'Feel free to tease us affectionately. We want a balance between humor and the love and connection between us.',
              ),
            },
          ],
        },
        {
          id: 'song',
          title: l10n('השיר', 'The song'),
          rows: [
            {
              label: l10n('סגנון', 'Style'),
              value: l10n('גוספל', 'Gospel'),
            },
            {
              label: l10n('קול', 'Voice'),
              value: l10n('גבר ואישה', 'Male and female'),
            },
            {
              label: l10n('וייב לשיר', 'Song vibe'),
              value: l10n(
                'משהו אישי, שמח ומצחיק, שגם ירגש אותנו ואת האנשים שמכירים אותנו.',
                'Something personal, happy and funny, that will also move us and the people who know us.',
              ),
            },
            {
              label: l10n('מילים שצריכות להופיע', 'Words that must appear'),
              value: l10n('כינוי החיבה שלנו — בייבילישס', 'Our pet name — Babylicious'),
            },
            { label: l10n('אורך', 'Length'), value: l10n('ארוך', 'Long') },
            { label: l10n('שפת השיר', 'Song language'), value: l10n('עברית', 'English') },
          ],
        },
        {
          id: 'video',
          title: l10n('הקליפ', 'The video'),
          rows: [
            {
              label: l10n('פורמט', 'Format'),
              value: l10n('מסך רחב (16:9) להקרנה באולם', 'Widescreen (16:9) for hall screening'),
            },
            {
              label: l10n('כתוביות', 'Subtitles'),
              value: l10n('כן — בסגנון קריוקי', 'Yes — karaoke style'),
            },
            {
              label: l10n('צבע כתוביות', 'Subtitle color'),
              value: l10n(
                'לבן, עם מילה מושרת ברקע צהוב',
                'White, with the sung word on a yellow background',
              ),
            },
            {
              label: l10n('הערות לקליפ', 'Video notes'),
              value: l10n(
                'נשמח לשלב תמונות ילדות ונעורים של שנינו, תמונות עם חברים ומשפחה ותמונות זוגיות. מעניין אותנו לראות את התמונות קמות לחיים, לצד סצנות יצירתיות שמבוססות על הסיפור שלנו. אפשר להשתעשע עם ההיכרות באפליקציה, ההרגלים שלנו, החיים בדירה והצעות הנישואים. חשוב לנו שנישאר מזוהים ושזה ירגיש אנחנו.',
                'We would love childhood and youth photos of both of us, photos with friends and family, and couple photos. We want to see the photos come to life, alongside creative scenes based on our story. Feel free to play with meeting on the app, our habits, life in the apartment and the proposals. It is important that we stay recognizable and that it feels like us.',
              ),
            },
          ],
        },
        {
          id: 'files',
          title: l10n('קבצים', 'Files'),
          rows: [
            {
              label: l10n('תמונות', 'Photos'),
              value: l10n('100', '100'),
            },
          ],
        },
      ],
    },
  },

  process: {
    eyebrow: l10n('התהליך', 'The Process'),
    heading: l10n('האם זה מסובך?', 'Is it complicated?'),
    subtitle: l10n(
      'לא. ארבעה שלבים ברורים — בוחרים, מספרים, שולחים, ואנחנו חוזרים אליכם.',
      'Not at all. Four clear steps — you choose, you tell us, you send, and we get back to you.',
    ),
    steps: [
      {
        step: 1,
        title: l10n('בוחרים את סוג הפרויקט', 'Choose your project type'),
        description: l10n(
          'שיר לחופה, קליפ מוזיקלי לשיר קיים, החוויה המלאה עם שיר מקורי וקליפ, או פרימיום עם סצנות שנוצרות במיוחד בשבילכם.',
          'A song for the chuppah, a music video for an existing song, the full experience with an original song and video, or Premium with custom scenes.',
        ),
      },
      {
        step: 2,
        title: l10n('שולחים פנייה קצרה', 'Send a free inquiry'),
        description: l10n(
          'השאירו פרטים ללא התחייבות. אורך הקליפ כ־2–3 דקות. לשינויים ולבקשות מיוחדות אפשר לפנות אלינו בכתב או בשיחת הטלפון.',
          'Leave your details with no obligation. Videos run about 2–3 minutes. You can send us special requests or changes in writing or mention them during our call.',
        ),
      },
      {
        step: 3,
        title: l10n('משלימים בזמן שלכם', 'Finish at your own pace'),
        description: l10n(
          'באזור האישי מספרים את הסיפור שלכם ומעלים תמונות לקליפ. אפשר גם לשלוח למשפחה ולחברים קישור שדרכו יוכלו להוסיף תמונות ישירות לפרויקט.',
          'In your personal area, share your story and upload photos for the video. You can also send family and friends a link so they can add photos directly to your project.',
        ),
      },
      {
        step: 4,
        title: l10n('אנחנו עוברים על הבקשה', 'We review your request'),
        description: l10n(
          'זמן ההפקה נספר לאחר קבלת כל החומרים, אישור שלנו ותשלום מלא. הפקת שיר אורכת עד 3 ימי עסקים והפקת קליפ רגיל עד 7 ימי עסקים. בפרימיום זמן ההפקה תלוי במורכבות העלילה.',
          'After we receive all materials, approve the project and receive full payment, allow up to 3 business days for a song or 7 for a standard video. Premium delivery times depend on the complexity of the storyline.',
        ),
      },
    ] satisfies HomeProcessStepMessage[],
  },

  pricing: {
    eyebrow: l10n('חבילות לחתונה', 'Wedding packages'),
    heading: l10n(
      'בחרו איך להפוך את הסיפור שלכם ליצירה לחתונה',
      'Choose how to turn your story into a wedding creation',
    ),
    subtitle: l10n(
      'שיר לחופה, קליפ מרגש, או החוויה המלאה — בחרו את החבילה שמתאימה לכם. עד סוף השנה: 40% הנחה על כל החבילות.',
      'A song for the chuppah, a moving clip, or the full experience — choose the package that fits you. Until the end of the year: 40% off all packages.',
    ),
  },
} as const;

export type WeddingsMessages = typeof WEDDINGS_MESSAGES;
