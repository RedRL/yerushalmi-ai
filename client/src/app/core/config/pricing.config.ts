import type {
  AddonId,
  AddonOption,
  MainProductId,
  MainProductOption,
  SelectableOption,
  SubtitlesId,
  VideoFormatId,
  VideoLengthId,
  VideoSourceId,
  SongLengthId,
  VocalistId,
} from '../../shared/models/pricing.model';
import { l10n, type L10nText, type Locale } from '../i18n/locale.types';

/** Anything with a Hebrew label and an optional English one. */
export interface LocalizedLabelSource {
  readonly labelHe: string;
  readonly labelEn?: string;
}

/**
 * Customer-facing label of a pricing option for `locale`.
 * Falls back to Hebrew when no English label exists.
 */
export function localizedOptionLabel(option: LocalizedLabelSource, locale: Locale): string {
  return locale === 'en' ? option.labelEn || option.labelHe : option.labelHe;
}

/** Customer-facing description of a pricing option for `locale`. */
export function localizedOptionDescription(
  option: { readonly descriptionHe?: string; readonly descriptionEn?: string },
  locale: Locale,
): string {
  return locale === 'en' ? option.descriptionEn || option.descriptionHe || '' : option.descriptionHe ?? '';
}

/** Customer-facing title of a main product for `locale`. */
export function localizedProductTitle(option: MainProductOption, locale: Locale): string {
  return locale === 'en' ? option.titleEn || option.titleHe : option.titleHe;
}

/** Bilingual view of an option label, for APIs that take `L10nText` (e.g. `LocaleService.tx`). */
export function optionLabelL10n(option: LocalizedLabelSource): L10nText {
  return l10n(option.labelHe, option.labelEn || option.labelHe);
}

/**
 * Frontend pricing configuration - used ONLY to render an immediate, friendly
 * price estimate while the customer configures their project.
 *
 * ⚠️ THE BACKEND IS THE SOURCE OF TRUTH. `server/src/pricing/pricing.config.ts`
 * recalculates the final trusted price from option identifiers alone and
 * ignores any total sent by the client. Keep the identifiers (the `id` /
 * record keys below) in sync with the backend file - the amounts are
 * duplicated here purely for optimistic UI and may briefly drift from the
 * backend until prices are finalized.
 *
 * ⚠️ TODO(pricing): All amounts below are TEMPORARY PLACEHOLDER VALUES. The
 * real business has not supplied final prices yet. Replace the numbers in
 * this file (and the matching backend file) once pricing is finalized.
 */

export const CURRENCY_SYMBOL = '₪';

/** Year-end sale: 40% off catalog prices through 31 Dec. */
export const YEAR_END_SALE_DISCOUNT_PERCENT = 40;

export function applyYearEndSale(originalPrice: number): number {
  return Math.round((originalPrice * (100 - YEAR_END_SALE_DISCOUNT_PERCENT)) / 100);
}

/**
 * Pre-sale catalog prices for the shortest included length — keep in sync with
 * server `MAIN_PRODUCT_ORIGINAL_PRICES`. Round amounts (not x90).
 */
export const MAIN_PRODUCT_ORIGINAL_PRICES = {
  song_only: 300,
  video_existing_song: 1200,
  video_new_song: 1400,
} as const;

/**
 * Sale package prices for the shortest included length — keep in sync with
 * server `MAIN_PRODUCT_INTRO_PRICES`. Longer clip lengths add a surcharge.
 */
export const MAIN_PRODUCT_INTRO_PRICES = {
  song_only: applyYearEndSale(MAIN_PRODUCT_ORIGINAL_PRICES.song_only),
  /** Video to an existing song — priced between song-only and the full experience. */
  video_existing_song: applyYearEndSale(MAIN_PRODUCT_ORIGINAL_PRICES.video_existing_song),
  /** Full experience base at the short length; medium/long add a surcharge. */
  video_new_song: applyYearEndSale(MAIN_PRODUCT_ORIGINAL_PRICES.video_new_song),
} as const;

/** @deprecated Use MAIN_PRODUCT_INTRO_PRICES.song_only */
export const NEW_SONG_BASE_PRICE = MAIN_PRODUCT_INTRO_PRICES.song_only;
/** @deprecated Use MAIN_PRODUCT_INTRO_PRICES.video_existing_song */
export const VIDEO_BASE_PRICE = MAIN_PRODUCT_INTRO_PRICES.video_existing_song;

export const MAIN_PRODUCT_OPTIONS: readonly MainProductOption[] = [
  {
    id: 'song_only',
    titleHe: 'שיר אישי',
    titleEn: 'Personal song',
    descriptionHe:
      'שיר מקורי שנכתב והופק במיוחד עבורכם, בהשראת הסיפור, האנשים והרגעים החשובים שלכם.',
    descriptionEn:
      'An original song written and produced especially for you, inspired by your story, your people and your important moments.',
  },
  {
    id: 'video_existing_song',
    titleHe: 'סרטון עם שיר קיים לבחירתכם',
    titleEn: 'Video with an existing song of your choice',
    descriptionHe:
      'יוצרים סרטון מרגש ומרשים שמספר את הסיפור שלכם, לרקע שיר שכבר קיים שתבחרו.',
    descriptionEn:
      'We create a moving, impressive video that tells your story, set to an existing song you choose.',
  },
  {
    id: 'video_new_song',
    titleHe: 'החוויה המלאה',
    titleEn: 'The full experience',
    descriptionHe:
      'קליפ מוזיקלי לרקע שיר מקורי — מהרעיון הראשון ועד הסרטון המוגמר.',
    descriptionEn:
      'A music video set to an original song — from the first idea to the finished clip.',
  },
];

export const PRODUCT_INCLUDES_NEW_SONG: Record<MainProductId, boolean> = {
  song_only: true,
  video_existing_song: false,
  video_new_song: true,
};

export const PRODUCT_INCLUDES_VIDEO: Record<MainProductId, boolean> = {
  song_only: false,
  video_existing_song: true,
  video_new_song: true,
};

/** Stored Hebrew id for the "surprise us" style choice (no preview audio). */
export const SURPRISE_SONG_STYLE = 'תפתיעו אותנו';

export const SONG_STYLE_OPTIONS: readonly string[] = [
  'פופ',
  'רוק',
  'ים תיכוני',
  'בלדה',
  'היפ הופ',
  'גוספל',
  'קאנטרי',
  'בלוז',
  'אינדי',
  'אחר',
  SURPRISE_SONG_STYLE,
];

/**
 * English display names for `SONG_STYLE_OPTIONS`. The Hebrew string stays the stored
 * value / identifier (it is what the backend and admin receive); this map is display-only.
 */
export const SONG_STYLE_LABELS_EN: Readonly<Record<string, string>> = {
  'פופ': 'Pop',
  'רוק': 'Rock',
  'ים תיכוני': 'Mediterranean',
  // Short form used only when the full English label would overflow a tone tile.
  'ים תיכוני__short': 'Med.',
  'בלדה': 'Ballad',
  'היפ הופ': 'Hip hop',
  'גוספל': 'Gospel',
  'קאנטרי': 'Country',
  'בלוז': 'Blues',
  'אינדי': 'Indie',
  'אחר': 'Other',
  [SURPRISE_SONG_STYLE]: 'Surprise us',
};

/** Display name of a song style (stored Hebrew value) for `locale`. */
export function localizedSongStyleLabel(style: string, locale: Locale, short = false): string {
  if (locale !== 'en') return style;
  if (short) {
    const shortLabel = SONG_STYLE_LABELS_EN[`${style}__short`];
    if (shortLabel) return shortLabel;
  }
  return SONG_STYLE_LABELS_EN[style] ?? style;
}

export const VOCALIST_OPTIONS: readonly { id: VocalistId; labelHe: string; labelEn: string }[] = [
  { id: 'male', labelHe: 'זמר', labelEn: 'Male singer' },
  { id: 'female', labelHe: 'זמרת', labelEn: 'Female singer' },
  { id: 'both', labelHe: 'שילוב של שניהם', labelEn: 'Both combined' },
  { id: 'surprise', labelHe: 'תפתיעו אותנו', labelEn: 'Surprise us' },
];

export function isVocalistId(value: string | null | undefined): value is VocalistId {
  return value === 'male' || value === 'female' || value === 'both' || value === 'surprise';
}

export const VIDEO_SOURCE_OPTIONS: readonly PriceableOptionLike<VideoSourceId>[] = [
  {
    id: 'customer_photos',
    labelHe: 'עריכה מתמונות שהלקוח מספק',
    labelEn: 'Edited from photos you provide',
    descriptionHe: 'עריכה מוזיקלית מתמונות שסיפקתם.',
    descriptionEn: 'Musical editing from the photos you provided.',
    price: 0,
    originalPrice: 0,
  },
];

export const DEFAULT_VIDEO_SOURCE: VideoSourceId = 'customer_photos';

/** Default output format for new video projects. */
export const DEFAULT_VIDEO_FORMAT: VideoFormatId = 'landscape';

/**
 * Length surcharges above the included short length.
 * These amounts are charged as-is and are not part of the year-end sale.
 */
export const LENGTH_SURCHARGES: Record<VideoLengthId, number> = {
  short: 0,
  medium: 190,
  long: 290,
};
/** @deprecated Use LENGTH_SURCHARGES.medium. */
export const CLIP_LENGTH_STEP_ORIGINAL_PRICE = LENGTH_SURCHARGES.medium;
/** @deprecated Use LENGTH_SURCHARGES.medium. */
export const SONG_ONLY_LENGTH_STEP_ORIGINAL_PRICE = LENGTH_SURCHARGES.medium;
/** @deprecated Use LENGTH_SURCHARGES.medium. */
export const LENGTH_HALF_STEP_PRICE = LENGTH_SURCHARGES.medium;
/** @deprecated Use LENGTH_SURCHARGES.medium. */
export const FULL_EXPERIENCE_LENGTH_HALF_STEP_PRICE = LENGTH_SURCHARGES.medium;
/** @deprecated Use LENGTH_SURCHARGES.medium. */
export const SONG_ONLY_LENGTH_HALF_STEP_PRICE = LENGTH_SURCHARGES.medium;
/**
 * Shortest selectable length for all packages.
 * Package intro prices are the "from" price for this length.
 */
export const PACKAGE_START_LENGTH_ID: VideoLengthId = 'short';
/** @deprecated Use PACKAGE_START_LENGTH_ID. */
export const EXISTING_SONG_START_LENGTH_ID: VideoLengthId = PACKAGE_START_LENGTH_ID;
/** Default length — cheapest package length (short). */
export const DEFAULT_LENGTH_ID: VideoLengthId = PACKAGE_START_LENGTH_ID;

type PriceableOptionLike<TId extends string> = SelectableOption<TId> & {
  price: number;
  originalPrice?: number;
};

export interface LengthOption extends PriceableOptionLike<SongLengthId> {
  durationHe: string;
  durationEn: string;
  songDescriptionHe: string;
  songDescriptionEn: string;
  clipDescriptionHe: string;
  clipDescriptionEn: string;
  weddingDescriptionHe: string;
  weddingDescriptionEn: string;
}

export interface VideoFormatOption extends PriceableOptionLike<VideoFormatId> {
  /** CSS `aspect-ratio` value shown as a visual preview in the configurator. */
  previewAspectRatio: string;
  previewOrientation: 'landscape' | 'portrait' | 'square';
}

const LENGTH_OPTION_DEFS: readonly {
  id: VideoLengthId;
  labelHe: string;
  labelEn: string;
  durationHe: string;
  durationEn: string;
  songDescriptionHe: string;
  songDescriptionEn: string;
  clipDescriptionHe: string;
  clipDescriptionEn: string;
  weddingDescriptionHe: string;
  weddingDescriptionEn: string;
}[] = [
  {
    id: 'short',
    labelHe: 'קצר',
    labelEn: 'Short',
    durationHe: 'כדקה עד דקה וחצי',
    durationEn: 'About 1 to 1.5 minutes',
    songDescriptionHe: 'שיר קצר וקולע — מתאים לברכה או לרגע ממוקד.',
    songDescriptionEn: 'A short, focused song — good for a greeting or a single moment.',
    clipDescriptionHe: 'מתאים לסטורי, לרילס או לרגע קצר ומרגש.',
    clipDescriptionEn: 'Fits a story, a reel, or a short emotional moment.',
    weddingDescriptionHe: 'מתאים לסטורי או לרגע קצר מהיום.',
    weddingDescriptionEn: 'Fits a story or a short moment from the day.',
  },
  {
    id: 'medium',
    labelHe: 'בינוני',
    labelEn: 'Medium',
    durationHe: 'כשתי דקות עד שתיים וחצי',
    durationEn: 'About 2 to 2.5 minutes',
    songDescriptionHe: 'שיר באורך סטנדרטי, עם מקום לסיפור.',
    songDescriptionEn: 'A standard-length song, with room for the story.',
    clipDescriptionHe: 'מתאים למתנה, ליום הולדת או להקרנה קצרה באירוע.',
    clipDescriptionEn: 'Fits a gift, a birthday, or a short screening at an event.',
    weddingDescriptionHe: 'מתאים למתנה לזוג או להקרנה קצרה בקבלת הפנים.',
    weddingDescriptionEn: 'Fits a gift for the couple or a short screening at the reception.',
  },
  {
    id: 'long',
    labelHe: 'ארוך',
    labelEn: 'Long',
    durationHe: '3 דקות ומעלה',
    durationEn: '3 minutes and up',
    songDescriptionHe: 'שיר מלא, עם יותר מקום לפרטים ולרגש.',
    songDescriptionEn: 'A full song, with more room for detail and emotion.',
    clipDescriptionHe: 'מתאים להקרנה מלאה באירוע, כשיש יותר סיפור לספר.',
    clipDescriptionEn: 'Fits a full screening at an event, when there is more story to tell.',
    weddingDescriptionHe: 'יכול להתאים כשיר שמוצג באולם החתונה.',
    weddingDescriptionEn: 'Can fit as a song shown in the wedding hall.',
  },
];

function buildLengthOptions(includeSurcharge: boolean): readonly LengthOption[] {
  return LENGTH_OPTION_DEFS.map((option) => {
    const price = includeSurcharge ? LENGTH_SURCHARGES[option.id] : 0;
    return {
      id: option.id,
      labelHe: option.labelHe,
      labelEn: option.labelEn,
      durationHe: option.durationHe,
      durationEn: option.durationEn,
      songDescriptionHe: option.songDescriptionHe,
      songDescriptionEn: option.songDescriptionEn,
      clipDescriptionHe: option.clipDescriptionHe,
      clipDescriptionEn: option.clipDescriptionEn,
      weddingDescriptionHe: option.weddingDescriptionHe,
      weddingDescriptionEn: option.weddingDescriptionEn,
      descriptionHe: option.clipDescriptionHe,
      descriptionEn: option.clipDescriptionEn,
      originalPrice: price,
      price,
    };
  });
}

const SURPRISE_SONG_LENGTH_OPTION: LengthOption = {
  id: 'surprise',
  labelHe: 'תפתיעו אותי',
  labelEn: 'Surprise me',
  durationHe: 'לפי הסיפור',
  durationEn: 'Based on the story',
  songDescriptionHe: 'נבחר את האורך שמתאים לסיפור שלכם.',
  songDescriptionEn: "We'll choose the length that fits your story.",
  clipDescriptionHe: 'נבחר את האורך שמתאים לסיפור שלכם.',
  clipDescriptionEn: "We'll choose the length that fits your story.",
  weddingDescriptionHe: 'נבחר את האורך שמתאים לסיפור שלכם.',
  weddingDescriptionEn: "We'll choose the length that fits your story.",
  descriptionHe: 'נבחר את האורך שמתאים לסיפור שלכם.',
  descriptionEn: "We'll choose the length that fits your story.",
  originalPrice: 0,
  price: 0,
};

/** Existing-song video: short / medium / long. */
export const VIDEO_LENGTH_OPTIONS = buildLengthOptions(true);

/** Full experience combined length: short / medium / long. */
export const SONG_LENGTH_OPTIONS_FULL_EXPERIENCE = buildLengthOptions(true);

/** Personal song only — short / medium / long / surprise, with no length surcharge. */
export const SONG_LENGTH_OPTIONS: readonly LengthOption[] = [
  ...buildLengthOptions(false),
  SURPRISE_SONG_LENGTH_OPTION,
];

export function getSongLengthOptions(
  mainProduct: MainProductId | null,
): readonly LengthOption[] {
  return mainProduct === 'video_new_song' ? SONG_LENGTH_OPTIONS_FULL_EXPERIENCE : SONG_LENGTH_OPTIONS;
}

export function getVideoLengthOptions(
  _mainProduct: MainProductId | null,
): readonly LengthOption[] {
  return VIDEO_LENGTH_OPTIONS;
}

export function getSongLengthPrice(
  mainProduct: MainProductId,
  lengthId: SongLengthId,
  useOriginal = false,
): number {
  const options =
    mainProduct === 'video_new_song' ? SONG_LENGTH_OPTIONS_FULL_EXPERIENCE : SONG_LENGTH_OPTIONS;
  const option = options.find((candidate) => candidate.id === lengthId);
  if (!option) return 0;
  return useOriginal ? (option.originalPrice ?? option.price) : option.price;
}

export function getVideoLengthPrice(lengthId: VideoLengthId, useOriginal = false): number {
  const option = VIDEO_LENGTH_OPTIONS.find((candidate) => candidate.id === lengthId);
  if (!option) return 0;
  return useOriginal ? (option.originalPrice ?? option.price) : option.price;
}

export function usesCombinedSongVideoLength(mainProduct: MainProductId | null): boolean {
  return mainProduct === 'video_new_song';
}

export function localizedLengthDuration(option: LengthOption, locale: Locale): string {
  return locale === 'en' ? option.durationEn : option.durationHe;
}

export function localizedLengthUseCase(
  option: LengthOption,
  locale: Locale,
  context: { weddings: boolean; songOnly: boolean },
): string {
  if (context.songOnly) {
    return locale === 'en' ? option.songDescriptionEn : option.songDescriptionHe;
  }
  if (context.weddings) {
    return locale === 'en' ? option.weddingDescriptionEn : option.weddingDescriptionHe;
  }
  return locale === 'en' ? option.clipDescriptionEn : option.clipDescriptionHe;
}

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
  return LENGTH_OPTION_DEFS.some((option) => option.id === value) ? (value as VideoLengthId) : '';
}

export function normalizeSongLengthId(value: string | null | undefined): SongLengthId | '' {
  if (value === 'surprise') return 'surprise';
  return normalizeLengthId(value);
}

export const VIDEO_FORMAT_OPTIONS: readonly VideoFormatOption[] = [
  { id: 'landscape', labelHe: '16:9', labelEn: '16:9', price: 0, originalPrice: 0, previewAspectRatio: '16 / 9', previewOrientation: 'landscape' },
  { id: 'classic', labelHe: '4:3', labelEn: '4:3', price: 0, originalPrice: 0, previewAspectRatio: '4 / 3', previewOrientation: 'landscape' },
  { id: 'square', labelHe: '1:1', labelEn: '1:1', price: 0, originalPrice: 0, previewAspectRatio: '1 / 1', previewOrientation: 'square' },
  { id: 'portrait', labelHe: '9:16', labelEn: '9:16', price: 0, originalPrice: 0, previewAspectRatio: '9 / 16', previewOrientation: 'portrait' },
  { id: 'portrait_3_4', labelHe: '3:4', labelEn: '3:4', price: 0, originalPrice: 0, previewAspectRatio: '3 / 4', previewOrientation: 'portrait' },
];

const VIDEO_FORMAT_IDS = new Set<VideoFormatId>(VIDEO_FORMAT_OPTIONS.map((option) => option.id));

export function normalizeVideoFormatId(value: string | null | undefined): VideoFormatId {
  if (value === 'portrait_feed') {
    return 'portrait_3_4';
  }

  return value && VIDEO_FORMAT_IDS.has(value as VideoFormatId) ? (value as VideoFormatId) : DEFAULT_VIDEO_FORMAT;
}

export const SUBTITLES_OPTIONS: readonly PriceableOptionLike<SubtitlesId>[] = [
  { id: 'none', labelHe: 'ללא כתוביות', labelEn: 'No subtitles', price: 0, originalPrice: 0 },
  { id: 'selected', labelHe: 'כתוביות מעוצבות', labelEn: 'Styled subtitles', price: 0, originalPrice: 0 },
];

/** Default subtitle text color when styled subtitles are selected. */
export const DEFAULT_SUBTITLES_COLOR = '#FFFFFF';
/** Default karaoke highlight color for the currently sung word. */
export const DEFAULT_SUBTITLES_HIGHLIGHT_COLOR = '#FFD60A';

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function normalizeHexColor(
  value: string | null | undefined,
  fallback: string,
): string {
  const trimmed = (value ?? '').trim();
  if (HEX_COLOR_PATTERN.test(trimmed)) return trimmed.toUpperCase();
  if (/^[0-9A-Fa-f]{6}$/.test(trimmed)) return `#${trimmed.toUpperCase()}`;
  return fallback;
}

const ADDON_ORIGINAL_PRICES = {
  social_short_version: 150,
  custom_intro: 120,
  outro_screen: 60,
  names_dates_overlay: 60,
  extra_version: 200,
  separate_audio_file: 50,
  extra_revision_round: 150,
  ai_image_fill: 0,
} as const;

export const ADDON_OPTIONS: readonly AddonOption[] = [
  { id: 'social_short_version', labelHe: 'גרסה קצרה לרשתות חברתיות', labelEn: 'Short version for social media', originalPrice: ADDON_ORIGINAL_PRICES.social_short_version, price: applyYearEndSale(ADDON_ORIGINAL_PRICES.social_short_version), videoOnly: true },
  { id: 'custom_intro', labelHe: 'פתיח מותאם אישית', labelEn: 'Custom intro', originalPrice: ADDON_ORIGINAL_PRICES.custom_intro, price: applyYearEndSale(ADDON_ORIGINAL_PRICES.custom_intro), videoOnly: true },
  { id: 'outro_screen', labelHe: 'מסך סיום', labelEn: 'End screen', originalPrice: ADDON_ORIGINAL_PRICES.outro_screen, price: applyYearEndSale(ADDON_ORIGINAL_PRICES.outro_screen), videoOnly: true },
  { id: 'names_dates_overlay', labelHe: 'שילוב שמות ותאריכים', labelEn: 'Names and dates overlay', originalPrice: ADDON_ORIGINAL_PRICES.names_dates_overlay, price: applyYearEndSale(ADDON_ORIGINAL_PRICES.names_dates_overlay), videoOnly: true },
  { id: 'extra_version', labelHe: 'גרסה נוספת', labelEn: 'Additional version', originalPrice: ADDON_ORIGINAL_PRICES.extra_version, price: applyYearEndSale(ADDON_ORIGINAL_PRICES.extra_version), videoOnly: false },
  { id: 'separate_audio_file', labelHe: 'מסירת קובץ אודיו נפרד', labelEn: 'Separate audio file delivery', originalPrice: ADDON_ORIGINAL_PRICES.separate_audio_file, price: applyYearEndSale(ADDON_ORIGINAL_PRICES.separate_audio_file), videoOnly: false },
  { id: 'extra_revision_round', labelHe: 'סבב תיקונים נוסף', labelEn: 'Extra revision round', originalPrice: ADDON_ORIGINAL_PRICES.extra_revision_round, price: applyYearEndSale(ADDON_ORIGINAL_PRICES.extra_revision_round), videoOnly: false },
  {
    id: 'ai_image_fill',
    labelHe: 'מילוי אוטומטי של התמונות לפורמט היציאה',
    labelEn: 'Automatic image fill for the output format',
    originalPrice: 0,
    price: 0,
    videoOnly: true,
    selectable: false,
  },
];

/** Always applied on video products — not offered as a configurator choice. */
export const ALWAYS_INCLUDED_VIDEO_ADDONS: readonly AddonId[] = ['ai_image_fill'];

export function findAddon(id: AddonId): AddonOption | undefined {
  return ADDON_OPTIONS.find((addon) => addon.id === id);
}

export function isSelectableAddon(id: AddonId): boolean {
  return findAddon(id)?.selectable !== false;
}
