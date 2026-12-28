import type { PackageDefinition } from './packages.config';
import { PACKAGE_CTA } from './packages.config';
import { l10n } from '../i18n/locale.types';
import { MAIN_PRODUCT_INTRO_PRICES, MAIN_PRODUCT_ORIGINAL_PRICES } from './pricing.config';

/** Wedding-specific package copy (same product IDs / prices as clips). */
export const WEDDING_PACKAGE_DEFINITIONS: readonly PackageDefinition[] = [
  {
    id: 'song_only',
    emoji: '🎵',
    title: l10n('שיר אישי', 'Personal song'),
    description: l10n(
      'שיר מקורי בהתאמה אישית — יכול להיות השיר שיתנגן תחת החופה, או מתנה מוזיקלית לערב.',
      'An original personalized song — perfect as a custom piece played under the chuppah, or a musical gift for the evening.',
    ),
    features: [
      l10n('✔ שיר מקורי בהתאמה אישית', '✔ Original, personalized song'),
      l10n('✔ מתאים לניגון תחת החופה', '✔ Suitable to play under the chuppah'),
      l10n('✔ שלושה סבבי תיקונים לשיר', '✔ Three revision rounds for the song'),
      l10n('✔ מסירה עד 3 ימי עסקים מתחילת העבודה', '✔ Delivery within 3 business days from production start'),
      l10n('✔ קובץ שמע באיכות גבוהה', '✔ High-quality audio file'),
    ],
    introPrice: MAIN_PRODUCT_INTRO_PRICES.song_only,
    originalPrice: MAIN_PRODUCT_ORIGINAL_PRICES.song_only,
    priceStartsFrom: false,
    cta: PACKAGE_CTA,
    featured: false,
  },
  {
    id: 'video_existing_song',
    emoji: '🎬',
    title: l10n('קליפ לשיר קיים לבחירתכם', 'Video for an existing song of your choice'),
    description: l10n(
      'יוצרים סרטון מרגש שמספר את הסיפור שלכם, לרקע שיר שכבר קיים שתבחרו.',
      'A moving video that tells your story, set to an existing song you choose.',
    ),
    features: [
      l10n('✔ קליפ בהתאמה אישית', '✔ Personalized music video'),
      l10n('✔ שימוש בשיר קיים לבחירתכם', '✔ Uses an existing song of your choice'),
      l10n('✔ סבב תיקונים אחד לסרטון', '✔ One revision round for the video'),
      l10n('✔ מסירה עד 7 ימי עסקים מתחילת העבודה', '✔ Delivery within 7 business days from production start'),
      l10n('✔ סרטון באיכות Full HD', '✔ Full HD video quality'),
    ],
    introPrice: MAIN_PRODUCT_INTRO_PRICES.video_existing_song,
    originalPrice: MAIN_PRODUCT_ORIGINAL_PRICES.video_existing_song,
    priceStartsFrom: false,
    cta: PACKAGE_CTA,
    featured: false,
  },
  {
    id: 'video_new_song',
    emoji: '💍',
    title: l10n('החוויה המלאה', 'The full experience'),
    description: l10n(
      'קליפ מוזיקלי לרקע שיר מקורי — מהרעיון ועד הסרטון המוגמר.',
      'A music video set to an original song — from the first idea to the finished clip.',
    ),
    features: [
      l10n('✔ שיר מקורי בהתאמה אישית', '✔ Original, personalized song'),
      l10n('✔ קליפ בהתאמה אישית', '✔ Personalized music video'),
      l10n('✔ שלושה סבבי תיקונים לשיר וסבב אחד לקליפ', '✔ Three revision rounds for the song and one for the video'),
      l10n('✔ מסירה עד 7 ימי עסקים מתחילת העבודה', '✔ Delivery within 7 business days from production start'),
      l10n('✔ סרטון באיכות Full HD', '✔ Full HD video quality'),
    ],
    introPrice: MAIN_PRODUCT_INTRO_PRICES.video_new_song,
    originalPrice: MAIN_PRODUCT_ORIGINAL_PRICES.video_new_song,
    priceStartsFrom: false,
    cta: PACKAGE_CTA,
    featured: true,
    recommendedBadge: l10n('מומלץ לחתונה', 'Recommended'),
  },
];
