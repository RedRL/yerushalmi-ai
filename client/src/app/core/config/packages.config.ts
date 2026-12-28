import type { MainProductId } from '../../shared/models/pricing.model';
import { l10n, type L10nText } from '../i18n/locale.types';
import { MAIN_PRODUCT_INTRO_PRICES, MAIN_PRODUCT_ORIGINAL_PRICES } from './pricing.config';

export interface PackageDefinition {
  readonly id: MainProductId;
  readonly emoji: string;
  readonly title: L10nText;
  readonly subtitle?: L10nText;
  readonly description: L10nText;
  readonly features: readonly L10nText[];
  /** Lowest package sale price (short length). */
  readonly introPrice: number;
  readonly originalPrice: number;
  /** When true, UI shows "החל מ" / "From" before the intro price. */
  readonly priceStartsFrom: boolean;
  readonly cta: L10nText;
  readonly featured: boolean;
  readonly recommendedBadge?: L10nText;
}

/** Introductory package CTA label — shared across all packages. */
export const PACKAGE_CTA = l10n('בואו נתחיל', "Let's get started");

/** @deprecated Use `PACKAGE_CTA.he` (or the bilingual `PACKAGE_CTA`). */
export const PACKAGE_CTA_HE = PACKAGE_CTA.he;

export const PACKAGE_DEFINITIONS: readonly PackageDefinition[] = [
  {
    id: 'song_only',
    emoji: '🎵',
    title: l10n('שיר אישי', 'Personal song'),
    description: l10n(
      'שיר מקורי שנכתב והופק במיוחד עבורכם, בהשראת הסיפור, האנשים והרגעים החשובים שלכם.',
      'An original song written and produced especially for you, inspired by your story, your people and your important moments.',
    ),
    features: [
      l10n('✔ שיר מקורי בהתאמה אישית', '✔ Original, personalized song'),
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
      'יוצרים סרטון מרגש ומרשים שמספר את הסיפור שלכם, לרקע שיר שכבר קיים שתבחרו.',
      'We create a moving, impressive video that tells your story, set to an existing song you choose.',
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
    emoji: '👑',
    title: l10n('החוויה המלאה', 'The full experience'),
    description: l10n(
      'קליפ מוזיקלי לרקע שיר מקורי — מהרעיון הראשון ועד הסרטון המוגמר.',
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
    recommendedBadge: l10n('מומלץ', 'Recommended'),
  },
];

export function findPackage(id: MainProductId): PackageDefinition {
  return PACKAGE_DEFINITIONS.find((pkg) => pkg.id === id) ?? PACKAGE_DEFINITIONS[0];
}
