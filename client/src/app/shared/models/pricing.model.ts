export type MainProductId = 'song_only' | 'video_existing_song' | 'video_new_song';

export type VideoSourceId = 'customer_photos' | 'ai_only' | 'mixed' | 'customer_videos';

export type VideoLengthId = 'short' | 'medium' | 'long';

export type SongLengthId = VideoLengthId | 'surprise';

export type VideoFormatId = 'landscape' | 'portrait' | 'portrait_3_4' | 'classic' | 'square' | 'both';

export type SubtitlesId = 'none' | 'selected' | 'full';

/** How karaoke highlights the currently sung word. */
export type KaraokeHighlightMode = 'word' | 'surround';

export type VocalistId = 'male' | 'female' | 'both' | 'surprise';

export type AddonId =
  | 'social_short_version'
  | 'custom_intro'
  | 'outro_screen'
  | 'names_dates_overlay'
  | 'extra_version'
  | 'separate_audio_file'
  | 'extra_revision_round'
  | 'ai_image_fill';

export interface MainProductOption {
  id: MainProductId;
  titleHe: string;
  titleEn: string;
  descriptionHe: string;
  descriptionEn: string;
}

export interface SelectableOption<TId extends string> {
  id: TId;
  /** Hebrew label - also the canonical value used for admin-facing output. */
  labelHe: string;
  /** English label for the customer-facing UI. Falls back to `labelHe` when missing. */
  labelEn?: string;
  descriptionHe?: string;
  descriptionEn?: string;
}

export interface PriceableOption<TId extends string> extends SelectableOption<TId> {
  /** Frontend estimate only - the backend recalculates this from `id`. */
  price: number;
  /** Pre-sale catalog price, shown struck through while the year-end sale is active. */
  originalPrice?: number;
}

export interface AddonOption extends PriceableOption<AddonId> {
  /** Used to filter which addons make sense to show for the current product/video selection. */
  videoOnly: boolean;
  /** When false, the addon is applied automatically and never shown as a customer choice. */
  selectable?: boolean;
}

/** Raw selection identifiers sent to the backend for trusted recalculation. */
export interface PricingSelection {
  mainProduct: MainProductId;
  videoSource?: VideoSourceId;
  videoLength?: VideoLengthId;
  songLength?: SongLengthId;
  videoFormat?: VideoFormatId;
  subtitles?: SubtitlesId;
  addons: AddonId[];
  couponCode?: string;
}

export interface PricingLineItem {
  id: string;
  labelHe: string;
  /** English label for the customer-facing UI. Falls back to `labelHe` when missing. */
  labelEn?: string;
  amount: number;
  quantity: number;
}

export interface PriceBreakdown {
  currency: 'ILS';
  lineItems: PricingLineItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  vatRate: number;
  vatAmount: number;
  total: number;
  isEstimate: true;
}
