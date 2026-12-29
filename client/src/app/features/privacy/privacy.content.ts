import { L10nText, l10n } from '../../core/i18n/locale.types';

/**
 * Customer-facing privacy policy. Tokens: `{brand}`, `{email}`, `{phone}`, `**bold**`,
 * and `[label](https://...)` for an external link.
 */

export interface PrivacySection {
  title: L10nText;
  paragraphs?: L10nText[];
  bullets?: L10nText[];
}

export const PRIVACY_LAST_UPDATED = l10n('22 בדצמבר 2026', '22 December 2026');

export const PRIVACY_CONTENT = {
  backLabel: l10n('→ חזרה לדף הבית', '← Back to home'),
  title: l10n('מדיניות פרטיות', 'Privacy policy'),
  updatedPrefix: l10n('עודכן לאחרונה:', 'Last updated:'),
  lastUpdated: PRIVACY_LAST_UPDATED,
  intro: l10n(
    'מדיניות זו מסבירה איזה מידע נאסף באתר {brand}, למה הוא משמש, עם מי הוא עשוי להיות משותף, ואיך אפשר לפנות בנושא פרטיות. היא חלה על דפי הקליפים והחתונות, על בניית הפרויקט ועל טופס יצירת הקשר.',
    'This policy explains what information is collected on the {brand} website, why it is used, who it may be shared with, and how to get in touch about privacy. It covers the clips and weddings pages, the project builder, and the contact form.',
  ),
  sections: [
    {
      title: l10n('1. מי אחראי למידע', '1. Who is responsible'),
      paragraphs: [
        l10n(
          'האתר {brand}, בכתובת https://yerushalmi.ai, מופעל על ידי הראל ירושלמי. הראל ירושלמי הוא האחראי לעיבוד המידע האישי שנאסף דרך האתר.',
          'The {brand} website, at https://yerushalmi.ai, is operated by Harel Yerushalmi. Harel Yerushalmi is responsible for the personal information processed through the website.',
        ),
        l10n(
          'לשאלות ולפניות בנושא פרטיות אפשר לכתוב ל-{email}, או לפנות בוואטסאפ במספר {phone} שמופיע באתר.',
          'For privacy questions and requests, email {email}, or use WhatsApp at {phone}, the number shown on the website.',
        ),
      ],
    },
    {
      title: l10n('2. גלישה בלי למסור פרטים', '2. Browsing without giving details'),
      paragraphs: [
        l10n(
          'אפשר לגלוש באתר, לצפות בדוגמאות ולקרוא את התקנון ואת מדיניות הפרטיות בלי להירשם ובלי למסור שם, טלפון או סיפור. מסירת מידע נדרשת רק כששולחים בקשת פרויקט או הודעה בטופס יצירת הקשר.',
          'You can browse the website, watch examples, and read the terms and this privacy policy without registering and without giving a name, phone number, or story. Information is needed only when you send a project request or a message through the contact form.',
        ),
      ],
    },
    {
      title: l10n('3. מידע שאתם מוסרים', '3. Information you choose to send'),
      paragraphs: [
        l10n(
          'בבקשת פרויקט נאסף מה שממלאים ובוחרים בבניית הפרויקט. לפי החבילה והשדות, זה יכול לכלול:',
          'A project request includes what you enter and choose in the project builder. Depending on the package and the fields, that can include:',
        ),
      ],
      bullets: [
        l10n(
          'שם, טלפון, אימייל, והודעה נוספת אם כתבתם.',
          'Name, phone number, email address, and an extra message if you write one.',
        ),
        l10n(
          'פרטי האדם והאירוע: שמות, סוג האירוע, תאריך, גיל, קרבה, תכונות, תחביבים, עיסוק, אנשים שחשוב להזכיר, אווירה, הסיפור והערות.',
          'Details about the person and the occasion: names, type of occasion, date, age, relationship, traits, hobbies, occupation, people to mention, mood, the story, and notes.',
        ),
        l10n(
          'העדפות לשיר ולקליפ, כולל שם או קישור של שיר קיים, וקוד קופון אם הוזן.',
          'Song and video preferences, including the name or link of an existing song, and a coupon code if you enter one.',
        ),
        l10n(
          'תמונות בלבד, כולל שם הקובץ, הערה קצרה וסדר ההופעה, כשהחבילה כוללת קליפ.',
          'Photos only, including the file name, a short note, and the order, when the package includes a video.',
        ),
        l10n(
          'האישורים שסימנתם: שיש לכם רשות לשלוח את החומרים, שאפשר לחזור אליכם, ושקראתם את התקנון.',
          'The confirmations you tick: that you may send the materials, that you may be contacted, and that you have read the terms.',
        ),
      ],
    },
    {
      title: l10n('4. מידע על אנשים אחרים', '4. Information about other people'),
      paragraphs: [
        l10n(
          'הסיפור, השמות, והתמונות יכולים לכלול מידע על אנשים אחרים, כולל קטינים. מי ששולח את הבקשה צריך לוודא שיש לו רשות למסור את המידע והחומרים האלה, ולהשתמש בהם לצורך יצירת הפרויקט, כמפורט בתקנון.',
          'The story, names, and photos may include information about other people, including minors. The person sending the request needs to make sure they have permission to provide those details and materials, and to use them to create the project, as described in the terms.',
        ),
      ],
    },
    {
      title: l10n('5. טופס יצירת הקשר', '5. The contact form'),
      paragraphs: [
        l10n(
          'טופס יצירת הקשר שולח שם, טלפון, אימייל והודעה. הוא לא שולח את הסיפור או את הקבצים של בניית הפרויקט.',
          'The contact form sends a name, phone number, email address, and message. It does not send the project story or the project files.',
        ),
      ],
    },
    {
      title: l10n('6. למה המידע משמש', '6. Why the information is used'),
      bullets: [
        l10n(
          'כדי לקרוא את הבקשה, להכין הצעת מחיר, לחזור אליכם, ואם הפרויקט יוצא לדרך — ליצור את השיר או הקליפ ולתאם את המסירה.',
          'To read the request, prepare a quote, reply to you, and, if the project goes ahead, create the song or video and arrange delivery.',
        ),
        l10n(
          'כדי לשלוח אישור עם מספר הפנייה לכתובת האימייל שנמסרה.',
          'To send a confirmation with the request number to the email address provided.',
        ),
        l10n(
          'כדי לענות על הודעה מטופס יצירת הקשר.',
          'To answer a message sent from the contact form.',
        ),
        l10n(
          'כדי להפעיל את כלי ההפקה שמתוארים בהמשך, כשהם נדרשים ליצירת השיר או הקליפ.',
          'To use the production tools described below, when they are needed to create the song or video.',
        ),
        l10n(
          'המידע לא נמכר. הוא משמש לטיפול בפנייה ובפרויקט, ולפרסום תוצר מוגמר רק לפי התקנון.',
          'The information is not sold. It is used to handle the inquiry and the project, and a finished piece is published only as the terms describe.',
        ),
      ],
    },
    {
      title: l10n('7. מה חובה ומה רשות', '7. What is required and what is optional'),
      paragraphs: [
        l10n(
          'מסירת המידע היא רשות. בלי הפרטים שמסומנים כחובה אי אפשר לשלוח את הבקשה או את ההודעה, ולכן גם אי אפשר לחזור אליכם לגביה.',
          'Giving this information is voluntary. Without the fields marked as required, the request or the message cannot be sent, and there is no way to reply about it.',
        ),
        l10n(
          'בבקשת פרויקט חובה למסור שם, טלפון ואימייל, ולאשר את שלושת האישורים בטופס. בדף הקליפים חובה גם שם האדם או האנשים, סוג האירוע, התאריך והסיפור. בדף החתונות חובה שמות בני הזוג, מי מכין את ההפתעה, כמה מילים על כל אחד, איך הכרתם, החיים המשותפים, האווירה והתאריך. אם בוחרים כינויים, חיית מחמד, סיפור הצעה או רגע מצחיק, צריך למלא גם את הפרטים שלהם.',
          'A project request needs a name, phone number, and email address, and the three confirmations on the form. On the clips page, the name of the person or people, the type of occasion, the date, and the story are also required. On the weddings page, the couple’s names, who is preparing the surprise, a few words about each person, how you met, life together, the mood, and the date are required. If you choose nicknames, a pet, a proposal story, or a funny moment, those details are required too.',
        ),
        l10n(
          'באזור האישי, בכל החבילות, מציינים מי מכין את המתנה, למי היא מיועדת, מי האדם ומה התכונות שלו או של כל אחד מבני הזוג, ומאשרים שיש רשות להשתמש בחומרים. כשנכתב שיר מקורי מציינים גם את אופי השיר. ביום הולדת, בבר או בת מצווה, בסתם ככה ובאירוע אחר חובה גם לספר מה האדם אוהב לעשות. בסתם ככה ובאירוע אחר חובה גם להסביר למה השיר או הקליפ עכשיו או מה מציינים. הסיפור חובה כשבני הזוג או האדם עצמו ממלאים את הטופס, וגם בקליפ ובשאר האירועים. כשחברים, משפחה או אדם אחר מכינים שיר לחתונה, הסיפור הוא רשות. ביום הולדת, בבר מצווה ובבת מצווה מציינים גם גיל. ביום הולדת, בסתם ככה ובאירוע אחר מציינים גם איך לפנות לאדם. בחתונה וביום נישואין מספרים גם איך הכירו ועל החיים המשותפים. עבודה ויום רגיל, משפט אופייני, מה מיוחד השנה, מה השתנה לאורך השנים, בגרות בתקופה הזו, אנשים קרובים, חלום, עוד רגע, רגע מהסיפור, איך בני הזוג משלימים זה את זה, מה חשוב שייאמר בשיר, מה אוהבים זה אצל זה ומה כל אחד אוהב לעשות באירוע זוגי הם רשות. בקליפ יש לאשר את יחס המסך והכתוביות ולהעלות את כמות התמונות הנדרשת לפרויקט. בשיתוף תמונות דרך קישור יש לציין שם שיוצג לבעלי הפרויקט. לקליפ עם שיר קיים מוסיפים שם שיר ומבצע או קישור. בחבילת שיר בלבד לא מתבקשים קבצים.',
          'In your project, for every package, tell us who is preparing the gift, who it is for, and who the person is and the traits of that person or each partner, and confirm permission to use the materials. When an original song is written, the song mood is also needed. A birthday, bar or bat mitzvah, just-because gift, or other occasion also needs what the person loves doing. A just-because gift or other occasion also needs why the song or video is for now, or what is being marked. The story is required when the couple or the person fill in the form, and also for a video and other occasions. When friends, family or someone else prepare a wedding song, the story is optional. A birthday, bar mitzvah, or bat mitzvah also needs the age. A birthday, just-because gift, or other occasion also needs how to refer to them. A wedding or anniversary also needs how they met and life together. Work and a typical day, a characteristic phrase, what is special this year, what changed over the years, growing up in this period, close people, a dream, another moment, a story moment, how the couple complement each other, what the song should say, what they love about each other, and what each partner loves doing are optional. For a video, confirm the aspect ratio and subtitles and upload the required number of photos. Contributors using a shared link provide a name visible to the project owner. For an existing song, add the title and artist or a link. Song-only projects require no files.',
        ),
        l10n(
          'בטופס יצירת הקשר חובה למסור שם, טלפון, אימייל והודעה.',
          'The contact form needs a name, phone number, email address, and message.',
        ),
      ],
    },
    {
      title: l10n('8. בקשה אינה הזמנה ואינה תשלום', '8. A request is not an order or a payment'),
      paragraphs: [
        l10n(
          'שליחת בקשה מהאתר אינה הזמנה מאושרת ואינה תשלום. האתר מציג הצעת מחיר לפי הבחירות בטופס. האתר לא גובה תשלום אונליין ולא אוסף פרטי כרטיס אשראי.',
          'Sending a request through the website is not a confirmed order and not a payment. The website shows a quote based on the choices in the form. The website does not take online payments and does not collect credit card details.',
        ),
      ],
    },
    {
      title: l10n('9. כלי הפקה חיצוניים', '9. External production tools'),
      paragraphs: [
        l10n(
          'כדי ליצור שיר או קליפ, מידע וחומרים שמסרתם עשויים להימסר לשירותים חיצוניים. זה חלק מביצוע השירות שביקשתם. האתר עצמו לא שולח את החומרים לכלים האלה בזמן הגלישה. המסירה נעשית בתהליך ההפקה, אחרי שהבקשה התקבלה.',
          'To create a song or video, information and materials you provided may be given to external services. That is part of carrying out the service you asked for. The website itself does not send those materials to these tools while you browse. They are used during production, after the request has been received.',
        ),
      ],
      bullets: [
        l10n(
          'ChatGPT: הסיפור ופרטים אישיים רלוונטיים עשויים להימסר כדי לכתוב מילים לשיר ולפתח את התוכן היצירתי. [מדיניות הפרטיות של OpenAI](https://openai.com/policies/privacy-policy/)',
          'ChatGPT: the story and relevant personal details may be provided to write song lyrics and develop the creative content. [OpenAI privacy policy](https://openai.com/policies/privacy-policy/)',
        ),
        l10n(
          'Suno: מילים שנכתבו בעזרת ChatGPT עשויות להימסר כדי ליצור את המוזיקה. המילים יכולות לכלול שמות ופרטים אישיים. [מדיניות הפרטיות של Suno](https://suno.com/privacy)',
          'Suno: lyrics written with the help of ChatGPT may be provided to create the music. Those lyrics may include names and personal details. [Suno privacy policy](https://suno.com/privacy)',
        ),
        l10n(
          'Kling: תמונות וסרטונים עשויים להימסר כדי ליצור תוכן וידאו מונפש ותוכן שנוצר בבינה מלאכותית. [מדיניות הפרטיות של Kling](https://kling.ai/docs/privacy-policy)',
          'Kling: photographs and videos may be provided to create animated and AI-generated video. [Kling privacy policy](https://kling.ai/docs/privacy-policy)',
        ),
        l10n(
          'CapCut: תמונות, סרטונים ותוכן שנוצר עשויים לעבור עיבוד בעריכה ובהפקה. [מדיניות הפרטיות של CapCut](https://web-sg.capcut.com/clause/privacy-policy)',
          'CapCut: photographs, videos, and generated content may be processed during editing and production. [CapCut privacy policy](https://web-sg.capcut.com/clause/privacy-policy)',
        ),
      ],
    },
    {
      title: l10n('10. שמירה מחוץ לישראל', '10. Processing outside Israel'),
      paragraphs: [
        l10n(
          'השירותים החיצוניים שמוזכרים במדיניות זו עשויים לעבד ולשמור מידע מחוץ לישראל, לפי המדיניות שלהם. אין כאן הבטחה שהם לא שומרים מידע, שלא ייעשה בו שימוש לאימון מודלים, או שהוא נמחק מיד אחרי ההעלאה. אפשר לקרוא את המדיניות של כל ספק בקישור שלידו.',
          'The external services named in this policy may process and store information outside Israel, under their own policies. This policy does not promise that they never keep information, never use it to train models, or delete uploaded materials immediately. Each provider’s policy is linked beside its name.',
        ),
      ],
    },
    {
      title: l10n('11. חומרים ופרסום התוצר', '11. Materials and publication'),
      paragraphs: [
        l10n(
          'התקנון קובע את ההרשאות לגבי החומרים ולגבי פרסום התוצר. מדיניות זו לא מוסיפה הרשאות מעבר לכך.',
          'The terms set the permissions for the materials and for publishing the finished piece. This policy does not add any permission beyond that.',
        ),
        l10n(
          'לפי התקנון, כל עוד לא הוסכם אחרת בכתב, אפשר להשתמש בתוצרים שנוצרו בפרויקט ולפרסם אותם באתר, ברשתות החברתיות, בתיק העבודות ובחומרי שיווק, כדי להציג את השירות. מי שמעדיף שהפרויקט לא יפורסם יכול לפנות לפני תחילת העבודה. חומרים גולמיים שלא נכללו בתוצר שפורסם לא יפורסמו בנפרד.',
          'Under the terms, unless otherwise agreed in writing, the finished pieces created for the project may be used and published on the website, on social media, in the portfolio, and in marketing materials, to show the service. Someone who prefers that the project not be published can get in touch before work begins. Raw materials that were not included in a published piece are not published separately.',
        ),
      ],
    },
    {
      title: l10n(
        '12. איפה המידע נשמר ולכמה זמן',
        '12. Where information is kept, and for how long',
      ),
      paragraphs: [
        l10n(
          'אין כיום תקופת שמירה קבועה, ואין מחיקה אוטומטית לפי לוח זמנים. זה לא אומר שיש זכות לשמור מידע אישי בלי הגבלה. אפשר לבקש מחיקה, כמפורט בסעיף הבקשות.',
          'There is currently no fixed retention period, and nothing is deleted automatically on a schedule. That does not mean personal information may be kept without limit. You can ask for deletion, as described in the section on requests.',
        ),
      ],
      bullets: [
        l10n(
          'בקשות פרויקט והודעות מטופס יצירת הקשר נשלחות במייל לתיבת הדואר של העסק, ונשמרות שם יחד עם ההתכתבות.',
          'Project requests and contact-form messages are emailed to the business inbox, and kept there together with the correspondence.',
        ),
        l10n(
          'פרטי הפנייה והפרויקט נשמרים ב־Supabase. כניסה בקוד למייל מאפשרת שמירה אוטומטית וגישה ממכשירים שונים. התמונות פרטיות ב־Cloudflare R2. קישור איסוף מאפשר העלאת תמונות בלבד למשך 14 יום או עד ביטולו. בעלי הפרויקט רואים את התמונות, ההערות ושם התורם אם נמסר. יש לקבל רשות לשתף. הורדות פנימיות קיימות ממשיכות להיות מוגנות ב־Cloudflare Access.',
          'Supabase stores inquiries and projects. Email codes allow cross-device access and autosave. Photos are private in Cloudflare R2. Anyone with a collection link can upload photos only for 14 days or until revoked. The project owner sees photos, notes and any supplied contributor name. Obtain permission before sharing. Existing internal downloads remain protected by Cloudflare Access.',
        ),
        l10n(
          'שירים וקליפים שהושלמו נשמרים לצורך המסירה, וככל שהם מתפרסמים — גם לצורך ההצגה לפי התקנון.',
          'Finished songs and videos are kept for delivery and, when they are published, for showing the work as the terms describe.',
        ),
        l10n(
          'התכתבות ורשומות שקשורות לפנייה או לפרויקט נשמרות כל עוד הן נדרשות לטיפול, לתיאום, או לחובה שחלה על העסק.',
          'Correspondence and records connected with an inquiry or a project are kept for as long as they are needed to handle it, coordinate it, or meet a duty that applies to the business.',
        ),
        l10n(
          'עוגיית כניסה זמנית משמשת לזיהוי. מזהה בקשה וטביעת הנתונים נשמרים בלשונית כדי למנוע כפילויות.',
          'A temporary session cookie identifies you. A request key and data fingerprint in the tab help prevent duplicates.',
        ),
      ],
    },
    {
      title: l10n('13. שירותים שמפעילים את האתר', '13. Services that run the website'),
      bullets: [
        l10n(
          'Resend משמש לשליחת המיילים של הבקשות, האישורים והודעות יצירת הקשר. [מדיניות הפרטיות של Resend](https://resend.com/legal/privacy-policy)',
          'Resend is used to send the emails for requests, confirmations, and contact messages. [Resend privacy policy](https://resend.com/legal/privacy-policy)',
        ),
        l10n(
          'Cloudflare R2 משמש לשמירת הקבצים שהועלו. הגישה לארכיוני הפרויקטים דרך staff.yerushalmi.ai ולהורדות קודמות דרך uploads.yerushalmi.ai מוגנת באמצעות Cloudflare Access. [מדיניות הפרטיות של Cloudflare](https://www.cloudflare.com/privacypolicy/)',
          'Cloudflare R2 is used to store uploaded files. Cloudflare Access protects project archives at staff.yerushalmi.ai and earlier downloads at uploads.yerushalmi.ai. [Cloudflare privacy policy](https://www.cloudflare.com/privacypolicy/)',
        ),
        l10n(
          'וואטסאפ נפתח רק אם לוחצים על קישור וואטסאפ. השיחה עצמה מתנהלת בוואטסאפ. [מדיניות הפרטיות של WhatsApp](https://www.whatsapp.com/legal/privacy-policy)',
          'WhatsApp opens only if you click a WhatsApp link. The conversation itself takes place on WhatsApp. [WhatsApp privacy policy](https://www.whatsapp.com/legal/privacy-policy)',
        ),
        l10n(
          'סרטונים באתר מוצגים דרך YouTube במצב הפרטיות המשופר של YouTube, כולל סרטון הרקע בדף הקליפים שמתחיל להתנגן מעצמו. כשהנגן נטען, הדפדפן עדיין פונה ל-YouTube ול-Google, גם אם עדיין לא אישרתם מדידה או פרסום. תמונות תצוגה של סרטונים עשויות להיטען גם הן משרתים של YouTube. [מדיניות הפרטיות של Google](https://policies.google.com/privacy)',
          'Videos on the website are shown through YouTube’s privacy-enhanced mode, including the background video on the clips page that starts on its own. When the player loads, the browser still contacts YouTube and Google, even if you have not allowed measurement or advertising. Video thumbnails may also load from YouTube’s servers. [Google privacy policy](https://policies.google.com/privacy)',
        ),
      ],
    },
    {
      title: l10n('14. מדידה, פרסום ועוגיות', '14. Measurement, advertising, and cookies'),
      paragraphs: [
        l10n(
          'Google Analytics 4 משמש להבנת התנועה באתר, אופן השימוש בו וביצועי האתר. Meta Pixel משמש למדידת ביצועי הפרסום, לשיוך פניות לפרסום ולשיפור הפרסום. המידע הזה נפרד מהסיפור, מהתמונות ומפרטי הקשר שאתם מוסרים כדי ליצור פרויקט.',
          'Google Analytics 4 is used to understand website traffic, how the site is used, and how it performs. The Meta Pixel is used to measure advertising, connect inquiries with ads, and improve advertising. That information is separate from the story, photographs, and contact details you provide to create a project.',
        ),
        l10n(
          'באתר הנוכחי הכלים האלה לא מופעלים לפני שנותנים לכך הסכמה. מדידה ופרסום הם שתי בחירות נפרדות. אישור הכל מפעיל את שתיהן. בניהול ההעדפות אפשר לבחור כל אחת בנפרד. התעלמות מחלון העוגיות, או מעבר לדף אחר בלי בחירה, אינם הסכמה. עד שהבחירה המתאימה ניתנת, הכלי נשאר כבוי.',
          'On the current website, these tools do not start until you agree to them. Measurement and advertising are two separate choices. Accept all turns both on. In preference management you can choose each one separately. Ignoring the cookie notice, or moving to another page without choosing, is not consent. Until the matching choice is given, that tool stays off.',
        ),
        l10n(
          'כשכלי מאושר, הוא עשוי לשמור עוגיות משלו ולקבל מידע כללי על השימוש באתר, כמו העמוד, סוג החבילה, שפת האתר וסכום הצעת המחיר. לא נשלחים אליו שם, טלפון, אימייל, סיפור, תמונות, קבצים או טקסט מהטפסים. סכום ההצעה אינו תשלום. אישור הטופס אינו אישור לעוגיות פרסום.',
          'When a tool is allowed, it may store its own cookies and receive general information about use of the site, such as the page, the package type, the site language, and the quote amount. It is not sent a name, phone number, email address, story, photographs, files, or text from the forms. A quote amount is not a payment. Agreeing to a form is not agreement to advertising cookies.',
        ),
        l10n(
          '[מדיניות הפרטיות של Google](https://policies.google.com/privacy) · [מדיניות הפרטיות של Meta](https://www.facebook.com/privacy/policy/)',
          '[Google privacy policy](https://policies.google.com/privacy) · [Meta privacy policy](https://www.facebook.com/privacy/policy/)',
        ),
        l10n(
          'בכל בקשה או הודעה שנשלחת מצורפים העמוד שממנו נשלחה ושפת האתר. אם הגעתם מקישור של קמפיין, פרטי הקמפיין נקראים מהקישור בזמן הביקור. הם נשמרים להמשך הביקור רק אחרי שאושרה מדידה או פרסום, לפי סוג הפרט. פרטי הקמפיין והעמוד הראשון מצורפים לפנייה רק אם אישרתם מדידה. מזהה של לחיצה על מודעה מצורף רק אם אישרתם מדידת פרסום. בלי האישור המתאים, פרטי הקמפיין לא מצורפים לפנייה.',
          'Every request or message that is sent includes the page it was sent from and the site language. If you arrived from a campaign link, the campaign details are read from the link during the visit. They are kept for the rest of the visit only after measurement or advertising is allowed, depending on the detail. Campaign details and the first page are attached to the inquiry only if you allowed measurement. An ad click identifier is attached only if you allowed advertising measurement. Without the matching permission, campaign details are not attached to the inquiry.',
        ),
        l10n(
          'בנפרד מהמדידה, הדפדפן שומר דברים שנחוצים לאתר עצמו: את הבחירה לגבי עוגיות, את השפה, את המטבע, את מזהה הפנייה ואת מיקום הגלילה בביקור. טיוטת הפנייה, כולל פרטי הקשר, נשמרת בדפדפן במכשיר הזה עד שהפנייה נשלחת בהצלחה או שנתוני האתר נמחקים. במכשיר משותף אחרים שמשתמשים באותו פרופיל דפדפן יכולים לראות אותה. השמירה הזו אינה תלויה באישור מדידה או פרסום.',
          'Separately from measurement, the browser keeps what the site itself needs: the cookie choice, the language, the currency, the inquiry key, and the scroll position for the visit. Your inquiry draft, including your contact details, is stored in this browser until submission succeeds or site data is cleared. Anyone using the same browser profile on a shared device can see it. That storage does not depend on allowing measurement or advertising.',
        ),
      ],
    },
    {
      title: l10n(
        '15. שינוי או ביטול של בחירת העוגיות',
        '15. Changing or withdrawing the cookie choice',
      ),
      paragraphs: [
        l10n(
          'אפשר לשנות את הבחירה בכל עת דרך «הגדרות עוגיות» בתחתית האתר. הקישור פותח את חלון העוגיות, ומשם אפשר לאשר הכל או לפתוח את ניהול ההעדפות. כדי לבטל הסכמה, מבטלים את הסימון ושומרים. אחרי הביטול האתר מפסיק לשלוח אירועים חדשים לכלי שבוטל, ומוחק עוגיות מדידה או פרסום של אותו כלי שנשמרו באתר עצמו. העדפות האתר, כמו הבחירה לגבי עוגיות ומזהה הפנייה, נשארות. עוגיות שספק שמר בדומיין שלו אפשר למחוק בהגדרות הדפדפן.',
          'You can change the choice at any time from “Cookie settings” at the bottom of the site. The link opens the cookie notice, and from there you can accept all or open preference management. To withdraw consent, clear the box and save. After withdrawal, the site stops sending new events to the tool that was turned off, and deletes that tool’s measurement or advertising cookies stored on this website. Site preferences, such as the cookie choice and the inquiry key, stay in place. Cookies that a provider stored on its own domain can be deleted in the browser settings.',
        ),
      ],
    },
    {
      title: l10n('16. אבטחה', '16. Security'),
      paragraphs: [
        l10n(
          'האתר פועל בחיבור HTTPS. אנחנו מגבילים את קצב שליחת הפניות והעלאת התמונות. קישור לאיסוף תמונות פוקע אחרי 14 יום או קודם לכן אם בוטל או אם הפרויקט הוגש סופית. לאחר ההגשה, רק מפעיל מורשה שהזדהה דרך Cloudflare Access יכול להוריד מ־staff.yerushalmi.ai ארכיון ZIP הכולל את פרטי הפרויקט, התשובות, התמונות, שמות התורמים והערותיהם. קישורי הורדה קודמים ב־uploads.yerushalmi.ai כפופים להזדהות ויכולים להישאר פעילים כל עוד הקבצים נשמרים. אמצעים אלה אינם מבטיחים אבטחה מוחלטת.',
          'The website uses HTTPS. We limit the rate of inquiry submissions and photo uploads. Collection links expire after 14 days or earlier if revoked or the project is submitted. After submission, only an authorized operator authenticated through Cloudflare Access can download a ZIP archive from staff.yerushalmi.ai containing project details, answers, photos, contributor names and notes. Earlier download links at uploads.yerushalmi.ai require authentication and may remain usable while the files are retained. These measures cannot guarantee absolute security.',
        ),
      ],
    },
    {
      title: l10n('17. בקשות בנושא המידע', '17. Requests about your information'),
      paragraphs: [
        l10n(
          'אפשר לפנות ל-{email} ולבקש לדעת איזה מידע אישי נשמר לגבי פנייה ששלחתם, לתקן פרט שאינו מדויק, או לבקש למחוק מידע וחומרים. אפשר גם לבטל הסכמה למדידה ולפרסום, ולפנות בכל שאלה או חשש בנושא פרטיות.',
          'You can write to {email} and ask what personal information is kept about an inquiry you sent, ask to correct a detail that is wrong, or ask to delete information and materials. You can also withdraw consent for measurement and advertising, and raise any privacy question or concern.',
        ),
        l10n(
          'ייתכן שיהיה צורך להשאיר מידע מסוים כדי לסיים עבודה שביקשתם, או כשיש חובה לשמור אותו. בקשת מחיקה מטופלת מול המידע שנמצא אצל מפעיל האתר. אין הבטחה שאפשר למחוק עותקים שנמצאים אצל ספק חיצוני, אלא אם הספק מאפשר זאת בפועל.',
          'Some information may need to be kept to finish work you asked for, or where there is a duty to keep it. A deletion request is handled for the information held by the website operator. There is no promise that copies held by an external provider can be deleted, unless that provider actually makes this possible.',
        ),
      ],
    },
    {
      title: l10n('18. עדכונים', '18. Updates'),
      paragraphs: [
        l10n(
          'אם המדיניות תשתנה, הנוסח המעודכן יפורסם בדף הזה ותאריך העדכון ישתנה.',
          'If this policy changes, the updated text will be published on this page and the date will change.',
        ),
      ],
    },
  ] satisfies PrivacySection[],
};
