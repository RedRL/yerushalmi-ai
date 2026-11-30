/**
 * Shared pricing identifiers and types for the YERUSHALMI.AI configurator.
 *
 * These identifiers MUST stay in sync with the frontend copy at
 * `client/src/app/core/config/pricing.config.ts`. There is no shared package
 * yet (kept intentionally simple for Milestone 1) - if the identifiers drift,
 * the backend price recalculation will silently ignore unknown selections.
 */

export type MainProductId = 'song_only' | 'video_existing_song' | 'video_new_song';

export type VideoSourceId = 'customer_photos' | 'ai_only' | 'mixed' | 'customer_videos';

export type VideoLengthId =
  | 'min_1_0'
  | 'min_1_5'
  | 'min_2_0'
  | 'min_2_5'
  | 'min_3_0'
  | 'min_3_5'
  | 'min_4_0'
  | 'min_4_5';

export type SongLengthId = VideoLengthId;

export type VideoFormatId = 'landscape' | 'portrait' | 'portrait_3_4' | 'classic' | 'square' | 'both';

export type SubtitlesId = 'none' | 'selected' | 'full';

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

/** Raw selection identifiers coming from the client. Never trust attached prices. */
export interface PricingSelection {
  mainProduct: MainProductId;
  videoSource?: VideoSourceId;
  videoLength?: VideoLengthId;
  songLength?: SongLengthId;
  videoFormat?: VideoFormatId;
  subtitles?: SubtitlesId;
  addons: AddonId[];
  /** Optional promo code. Unknown values are ignored by the pricing engine. */
  couponCode?: string;
}

export interface PriceLineItem {
  id: string;
  labelHe: string;
  amount: number;
  quantity: number;
}

export interface PriceBreakdown {
  currency: 'ILS';
  lineItems: PriceLineItem[];
  subtotal: number;
  /** Shekel amount taken off the subtotal. 0 unless a known coupon was supplied. */
  discount: number;
  /** Canonical coupon code when a discount was applied. */
  couponCode?: string;
  /** Reserved for future VAT handling. Always 0 in Milestone 1 (prices are not final). */
  vatRate: number;
  vatAmount: number;
  total: number;
  /** Always true until real payment/checkout is introduced. */
  isEstimate: true;
}
