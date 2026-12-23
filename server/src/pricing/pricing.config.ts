import type {
  AddonId,
  MainProductId,
  SongLengthId,
  SubtitlesId,
  VideoFormatId,
  VideoLengthId,
  VideoSourceId,
} from './pricing.types';

/**
 * Centralized pricing configuration - the single source of truth for the API.
 *
 * ⚠️ TODO(pricing): All amounts below are TEMPORARY PLACEHOLDER VALUES for
 * development only. The real business has not supplied final prices yet.
 * Replace the numbers in this file once pricing is finalized. Do not add
 * prices anywhere else in the codebase.
 *
 * All amounts are in ILS (₪) and VAT-exclusive.
 */

export const CURRENCY = 'ILS' as const;

/** Charged when the request includes a brand new personal song. @deprecated */
export const NEW_SONG_BASE_PRICE = 200;

/** Charged when the request includes any video creation. @deprecated */
export const VIDEO_BASE_PRICE = 750;

/** Year-end sale: 40% off catalog prices through 31 Dec. */
export const YEAR_END_SALE_DISCOUNT_PERCENT = 40;

export function applyYearEndSale(originalPrice: number): number {
  return Math.round((originalPrice * (100 - YEAR_END_SALE_DISCOUNT_PERCENT)) / 100);
}

/** Pre-sale catalog prices for the shortest included length. Round amounts (not x90). */
export const MAIN_PRODUCT_ORIGINAL_PRICES: Record<MainProductId, number> = {
  song_only: 300,
  video_existing_song: 1200,
  video_new_song: 1400,
};

/**
 * Sale package prices for the shortest included length.
 * Longer clip lengths add a surcharge.
 */
export const MAIN_PRODUCT_INTRO_PRICES: Record<MainProductId, number> = {
  song_only: applyYearEndSale(MAIN_PRODUCT_ORIGINAL_PRICES.song_only),
  video_existing_song: applyYearEndSale(MAIN_PRODUCT_ORIGINAL_PRICES.video_existing_song),
  video_new_song: applyYearEndSale(MAIN_PRODUCT_ORIGINAL_PRICES.video_new_song),
};

export const MAIN_PRODUCT_LABELS: Record<MainProductId, string> = {
  song_only: 'שיר אישי',
  video_existing_song: 'סרטון עם שיר לבחירתכם',
  video_new_song: 'החוויה המלאה',
};

/** Whether a given main product requires a newly written song. */
export const PRODUCT_INCLUDES_NEW_SONG: Record<MainProductId, boolean> = {
  song_only: true,
  video_existing_song: false,
  video_new_song: true,
};

/** Whether a given main product includes video creation. */
export const PRODUCT_INCLUDES_VIDEO: Record<MainProductId, boolean> = {
  song_only: false,
  video_existing_song: true,
  video_new_song: true,
};

export const VIDEO_SOURCE_PRICES: Record<VideoSourceId, { labelHe: string; price: number }> = {
  customer_photos: { labelHe: 'עריכה מתמונות שהלקוח מספק', price: 0 },
  customer_videos: { labelHe: 'עריכה מתמונות שהלקוח מספק', price: 0 },
  mixed: { labelHe: 'שילוב חלקי של סרטוני AI שלא ממה שסיפק הלקוח', price: 100 },
  ai_only: { labelHe: 'רוב או כל הסרטון מסרטוני AI שלא מהחומרים שסיפק הלקוח', price: 200 },
};

/**
 * Length surcharges above the included short length.
 * These amounts are charged as-is and are not part of the year-end sale.
 */
export const LENGTH_SURCHARGES: Record<VideoLengthId, number> = {
  short: 0,
  medium: 190,
  long: 290,
};
/** Shortest selectable length for all packages. */
export const PACKAGE_START_LENGTH_ID: VideoLengthId = 'short';
/** @deprecated Use PACKAGE_START_LENGTH_ID. */
export const EXISTING_SONG_START_LENGTH_ID: VideoLengthId = PACKAGE_START_LENGTH_ID;

const LENGTH_PRICE_DEFS: readonly {
  id: VideoLengthId;
  labelHe: string;
}[] = [
  { id: 'short', labelHe: 'קצר (כדקה עד דקה וחצי)' },
  { id: 'medium', labelHe: 'בינוני (כשתי דקות עד שתיים וחצי)' },
  { id: 'long', labelHe: 'ארוך (3 דקות ומעלה)' },
];

function buildLengthPrices(includeSurcharge: boolean): Record<
  VideoLengthId,
  { labelHe: string; price: number; originalPrice: number }
> {
  return LENGTH_PRICE_DEFS.reduce(
    (acc, option) => {
      const price = includeSurcharge ? LENGTH_SURCHARGES[option.id] : 0;
      acc[option.id] = {
        labelHe: option.labelHe,
        originalPrice: price,
        price,
      };
      return acc;
    },
    {} as Record<VideoLengthId, { labelHe: string; price: number; originalPrice: number }>,
  );
}

/** Personal song only — short / medium / long / surprise, with no length surcharge. */
export const SONG_LENGTH_PRICES: Record<
  SongLengthId,
  { labelHe: string; price: number; originalPrice: number }
> = {
  ...buildLengthPrices(false),
  surprise: { labelHe: 'תפתיעו אותי', originalPrice: 0, price: 0 },
};

/** Full experience combined length: short / medium / long. */
export const SONG_LENGTH_FULL_EXPERIENCE_PRICES = buildLengthPrices(true);

export function usesCombinedSongVideoLength(mainProduct: MainProductId): boolean {
  return mainProduct === 'video_new_song';
}

export function getSongLengthOption(
  mainProduct: MainProductId,
  lengthId: SongLengthId,
): { labelHe: string; price: number; originalPrice: number } | undefined {
  if (usesCombinedSongVideoLength(mainProduct)) {
    return lengthId === 'surprise' ? undefined : SONG_LENGTH_FULL_EXPERIENCE_PRICES[lengthId];
  }
  return SONG_LENGTH_PRICES[lengthId];
}

/** Existing-song video: short / medium / long. */
export const VIDEO_LENGTH_PRICES = buildLengthPrices(true);

export const LEGACY_LENGTH_ID_MAP: Record<string, VideoLengthId> = {
  up_to_2_min: 'medium',
  up_to_3_min: 'long',
  up_to_4_min: 'long',
  min_1_0: 'short',
  min_1_5: 'short',
  min_2_0: 'medium',
  min_2_5: 'medium',
  min_3_0: 'long',
  min_3_5: 'long',
  min_4_0: 'long',
  min_4_5: 'long',
};

export function normalizeLengthId(value: string | null | undefined): VideoLengthId | '' {
  if (!value) return '';
  if (LEGACY_LENGTH_ID_MAP[value]) return LEGACY_LENGTH_ID_MAP[value];
  return LENGTH_PRICE_DEFS.some((option) => option.id === value) ? (value as VideoLengthId) : '';
}

export function normalizeSongLengthId(value: string | null | undefined): SongLengthId | '' {
  if (value === 'surprise') return 'surprise';
  return normalizeLengthId(value);
}

export const VIDEO_FORMAT_PRICES: Record<VideoFormatId, { labelHe: string; price: number }> = {
  landscape: { labelHe: '16:9', price: 0 },
  portrait: { labelHe: '9:16', price: 0 },
  portrait_3_4: { labelHe: '3:4', price: 0 },
  classic: { labelHe: '4:3', price: 0 },
  square: { labelHe: '1:1', price: 0 },
  both: { labelHe: 'שני הפורמטים', price: 0 },
};

export const SUBTITLES_PRICES: Record<SubtitlesId, { labelHe: string; price: number }> = {
  none: { labelHe: 'ללא כתוביות', price: 0 },
  selected: { labelHe: 'כתוביות מעוצבות', price: 0 },
  full: { labelHe: 'כתוביות מלאות', price: 0 },
};

const ADDON_ORIGINAL_PRICES: Record<AddonId, number> = {
  social_short_version: 150,
  custom_intro: 120,
  outro_screen: 60,
  names_dates_overlay: 60,
  extra_version: 200,
  separate_audio_file: 50,
  extra_revision_round: 150,
  ai_image_fill: 0,
};

export const ADDON_CONFIG: Record<AddonId, { labelHe: string; price: number; originalPrice: number }> = {
  social_short_version: {
    labelHe: 'גרסה קצרה לרשתות חברתיות',
    originalPrice: ADDON_ORIGINAL_PRICES.social_short_version,
    price: applyYearEndSale(ADDON_ORIGINAL_PRICES.social_short_version),
  },
  custom_intro: {
    labelHe: 'פתיח מותאם אישית',
    originalPrice: ADDON_ORIGINAL_PRICES.custom_intro,
    price: applyYearEndSale(ADDON_ORIGINAL_PRICES.custom_intro),
  },
  outro_screen: {
    labelHe: 'מסך סיום',
    originalPrice: ADDON_ORIGINAL_PRICES.outro_screen,
    price: applyYearEndSale(ADDON_ORIGINAL_PRICES.outro_screen),
  },
  names_dates_overlay: {
    labelHe: 'שילוב שמות ותאריכים',
    originalPrice: ADDON_ORIGINAL_PRICES.names_dates_overlay,
    price: applyYearEndSale(ADDON_ORIGINAL_PRICES.names_dates_overlay),
  },
  extra_version: {
    labelHe: 'גרסה נוספת',
    originalPrice: ADDON_ORIGINAL_PRICES.extra_version,
    price: applyYearEndSale(ADDON_ORIGINAL_PRICES.extra_version),
  },
  separate_audio_file: {
    labelHe: 'מסירת קובץ אודיו נפרד',
    originalPrice: ADDON_ORIGINAL_PRICES.separate_audio_file,
    price: applyYearEndSale(ADDON_ORIGINAL_PRICES.separate_audio_file),
  },
  extra_revision_round: {
    labelHe: 'סבב תיקונים נוסף',
    originalPrice: ADDON_ORIGINAL_PRICES.extra_revision_round,
    price: applyYearEndSale(ADDON_ORIGINAL_PRICES.extra_revision_round),
  },
  ai_image_fill: {
    labelHe: 'מילוי אוטומטי של התמונות לפורמט היציאה',
    originalPrice: 0,
    price: 0,
  },
};

/** Reserved for future use - VAT is not applied to estimates in Milestone 1. */
export const VAT_RATE = 0;
