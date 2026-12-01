import { L10nText, l10n } from '../../core/i18n/locale.types';
import type {
  HomeCreationMethod,
  HomeCreationStageMessage,
  HomeProcessStepMessage,
} from '../home/home.messages';

/**
 * Bilingual marketing + wedding-configurator copy for `/weddings`.
 * Process / creation structure mirrors HOME_MESSAGES; pricing & hero are wedding-specific.
 */

export interface WeddingsCreationStageMessage {
  step: number;
  title: L10nText;
  description: L10nText;
  method: HomeCreationMethod;
  methodLabel: L10nText;
}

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
      'הנה דוגמה לקליפ חתונה בסגנון שלנו — כדי שתרגישו את האווירה לפני שמתחילים.',
      'Here is an example of a wedding clip in our style — so you can feel the vibe before you begin.',
    ),
    label: l10n('סרטון דוגמה', 'Example video'),
    videoTitleHe: l10n('בייבילישס — דוגמת קליפ חתונה', 'Babylicious — wedding clip example'),
    videoTitleEn: l10n('Babylicious — wedding clip example', 'Babylicious — wedding clip example'),
    languageNote: l10n(
      'כדי לצפות בגרסה האנגלית של הסרטון, החליפו את שפת הדף לאנגלית.',
      'To watch the Hebrew version of the video, switch the page language to Hebrew.',
    ),
    packageBadge: l10n('החוויה המלאה', 'The full experience'),
    packageBadgeAria: l10n(
      'החוויה המלאה — קליפ מוזיקלי',
      'The full experience — music video',
    ),
    summaryLink: l10n(
      'לצפייה בסיכום הבקשה שהוגשה לקליפ הזה',
      'View the project submission summary for this clip',
    ),
    aiScenesNote: l10n(
      'לפעמים נשלב בקליפ סרטונים שנוצרים על בסיס התמונות של הזוג — לא רק תמונות מונפשות ישירות — כדי לקדם את העלילה טוב יותר. אפשר לראות זאת ב״בייבילישס״ ברוב סצנות הבתים בשיר. הדמויות בסצנות כאלה לא תמיד זהות לגמרי לתמונות. אם אינכם מעוניינים בשימוש כזה, ציינו זאת בהערות בבניית הפרויקט.',
      'Sometimes we include clips generated from the couple\'s photos — not only directly animated photos — to better advance the story. You can see this in "Babylicious" in most of the verse scenes of the song. Characters in those scenes are not always fully identical to the photos. If you prefer not to use this, note it in the comments when building your project.',
    ),
    summaryDialog: {
      title: l10n('סיכום בקשת הפרויקט — בייבילישס', 'Project submission summary — Babylicious'),
      intro: l10n(
        'כך נראית בקשה מלאה לטופס הפנייה עבור הקליפ הזה.',
        'This is what a filled project request for this clip looks like.',
      ),
      close: l10n('סגירת החלון', 'Close dialog'),
      sections: [
        {
          id: 'product',
          title: l10n('סוג הפרויקט', 'Project type'),
          rows: [
            {
              label: l10n('חבילה', 'Package'),
              value: l10n('החוויה המלאה — קליפ מוזיקלי לחתונה', 'Full experience — wedding music video'),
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
            { label: l10n('אורך', 'Length'), value: l10n('כ־3 דקות', 'About 3 minutes') },
            { label: l10n('שפת השיר', 'Song language'), value: l10n('עברית', 'Hebrew') },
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
          'שיר לחופה, קליפ מוזיקלי לשיר קיים, או החוויה המלאה — קליפ מוזיקלי לרקע שיר מקורי.',
          'A song for the chuppah, a music video for an existing song, or the full experience — a music video set to an original song.',
        ),
      },
      {
        step: 2,
        title: l10n('מתאימים את האפשרויות', 'Customize your options'),
        description: l10n(
          'בוחרים סגנון מוזיקלי, סוג וידאו, כתוביות, אורך ותוספות.',
          'Pick a musical style, video type, subtitles, length and add-ons.',
        ),
      },
      {
        step: 3,
        title: l10n('שולחים פרטים וחומרים', 'Send details and materials'),
        description: l10n(
          'מספיקות תמונות ותיאור קצר של הסיפור שלכם — אנחנו בונים את הקליפ מהתמונות, ולעיתים משלימים סצנות שהומצאו ב-AI על בסיסן כדי לספר את הסיפור טוב יותר.',
          'A few photos and a short description of your story are enough — we build the video from your photos, sometimes adding AI-invented scenes based on them to tell the story better.',
        ),
      },
      {
        step: 4,
        title: l10n('אנחנו עוברים על הבקשה', 'We review your request'),
        description: l10n(
          'לאחר מעבר על החומרים והפרטים, אנחנו חוזרים אליכם לאישור סופי. שיר אישי בלבד נמסר עד שלושה ימי עסקים; קליפ — עד שבעה ימי עסקים ממועד האישור שלנו שהעבודה החלה.',
          'After reviewing the materials and details, we get back to you for final approval. A personal song only is delivered within three business days; a video — within seven business days from the date we confirm that work has begun.',
        ),
      },
    ] satisfies HomeProcessStepMessage[],
  },

  creation: {
    eyebrow: l10n('שקיפות', 'Transparency'),
    heading: l10n('איך באמת נוצר קליפ כזה?', 'How is a video like this really made?'),
    subtitle: l10n(
      'בינה מלאכותית יכולה לעשות היום הרבה מאוד. אבל כדי ליצור קליפ כזה צריך לשלב כלים שונים — וגם עבודה ידנית מדויקת.',
      'Artificial intelligence can do a great deal today. But creating a video like this takes a combination of different tools — plus precise manual work.',
    ),
    methodLabels: {
      manual: l10n('ידני', 'Manual'),
      ai: l10n('כלי AI', 'AI tools'),
      hybrid: l10n('AI + ידני', 'AI + manual'),
    },
    stages: [
      {
        step: 1,
        title: l10n('כתיבת השיר', 'Writing the song'),
        description: l10n(
          'השיר נכתב גם באמצעות כלי AI. נכתבת סקיצה ראשונית לשיר, שמתבססת על המידע שסיפקתם. כלי AI לא מתמחים כיום בכתיבת שירים, ולכן נדרשת גם התערבות וכתיבה ידנית. עם ידע וניסיון רב בכתיבה והלחנת שירים — זה חלק שאנחנו מתערבים בו בעצמנו, וברמה גבוהה.',
          'The song is written partly with AI tools. A first draft is created based on the information you provided. AI tools are not yet specialized in songwriting, so manual intervention and writing are also required. With extensive knowledge and experience in writing and composing songs, this is a part we handle ourselves, to a high standard.',
        ),
        method: 'hybrid',
        methodLabel: l10n('AI + ידני', 'AI + manual'),
      },
      {
        step: 2,
        title: l10n('הלחנה', 'Composition'),
        description: l10n(
          'תהליך ההלחנה נעשה באמצעות כלי AI. גם כאן התוצאות דורשות פעמים רבות תיקונים והתערבות ידנית, עד שהשיר מרגיש מדויק.',
          'The composition process is done with AI tools. Here too, the results often require corrections and manual intervention until the song feels just right.',
        ),
        method: 'hybrid',
        methodLabel: l10n('AI + ידני', 'AI + manual'),
      },
      {
        step: 3,
        title: l10n('עריכת התמונות', 'Photo editing'),
        description: l10n(
          'התמונות שאתם שולחים עוברות עריכה בכלי AI. אפשר גם לשלוח תמונות ישנות בשחור-לבן — והן יקבלו צבע. כל התמונות מותאמות לפורמט שנבחר, כולל מילוי אוטומטי של הקצוות באמצעות כלי AI.',
          'The photos you send are edited with AI tools. You can even send old black-and-white photos — and they will be colorized. All photos are adapted to the chosen format, including automatic edge filling with AI tools.',
        ),
        method: 'ai',
        methodLabel: l10n('כלי AI', 'AI tools'),
      },
      {
        step: 4,
        title: l10n('הנפשה', 'Animation'),
        description: l10n(
          'התמונות מונפשות באמצעות כלי AI שונים, והופכות לסצנות וידאו. גם כאן יש תהליך ידני: אנחנו בוחרים אילו תמונות מתאימות להיות מונפשות יחד. חלק מהסרטונים נוצרים לפעמים רק על סמך התמונות, כדי לקדם טוב יותר את העלילה בקליפ — הדמויות שם לא תמיד זהות ב־100% לתמונות, ואפשר לבקש בהערות שלא לשלב קטעים כאלה.',
          'The photos are animated using various AI tools and turned into video scenes. Here too there is a manual process: we choose which photos work well animated together. Some clips are sometimes created from the photos alone to better advance the story in the video — characters there are not always 100% identical to the photos, and you can ask in the notes not to include such segments.',
        ),
        method: 'hybrid',
        methodLabel: l10n('AI + ידני', 'AI + manual'),
      },
      {
        step: 5,
        title: l10n('עריכת הווידאו', 'Video editing'),
        description: l10n(
          'התוכן של הסרטונים מותאם לשיר עצמו. זה תהליך ידני: אנחנו בוחרים תוכן שיתאים למילות השיר ולמוזיקה במקום המתאים.',
          'The content of the clips is matched to the song itself. This is a manual process: we choose content that fits the lyrics and the music at the right moment.',
        ),
        method: 'manual',
        methodLabel: l10n('ידני', 'Manual'),
      },
      {
        step: 6,
        title: l10n('כתוביות', 'Subtitles'),
        description: l10n(
          'הכתוביות נוצרות רק באמצעות כלי AI — מותאמות לקצב ולמילים של השיר.',
          'Subtitles are created using AI tools only — timed to the rhythm and lyrics of the song.',
        ),
        method: 'ai',
        methodLabel: l10n('כלי AI', 'AI tools'),
      },
    ] satisfies HomeCreationStageMessage[],
  },

  pricing: {
    eyebrow: l10n('חבילות לחתונה', 'Wedding packages'),
    heading: l10n(
      'בחרו איך להפוך את הסיפור שלכם ליצירה לחתונה',
      'Choose how to turn your story into a wedding creation',
    ),
    subtitle: l10n(
      'שיר לחופה, קליפ מרגש, או החוויה המלאה — בחרו את החבילה שמתאימה לכם.',
      'A song for the chuppah, a moving clip, or the full experience — choose the package that fits you.',
    ),
  },
} as const;

export type WeddingsMessages = typeof WEDDINGS_MESSAGES;
