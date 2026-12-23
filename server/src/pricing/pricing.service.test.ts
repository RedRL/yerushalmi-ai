import { describe, expect, it } from 'vitest';
import { calculatePriceBreakdown } from './pricing.service';
import {
  ADDON_CONFIG,
  MAIN_PRODUCT_INTRO_PRICES,
  SUBTITLES_PRICES,
  VIDEO_FORMAT_PRICES,
  VIDEO_LENGTH_PRICES,
  VIDEO_SOURCE_PRICES,
} from './pricing.config';
import type { PricingSelection } from './pricing.types';

describe('calculatePriceBreakdown', () => {
  it('charges the song package intro price for song_only', () => {
    const selection: PricingSelection = { mainProduct: 'song_only', addons: [] };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only);
    expect(breakdown.lineItems.some((item) => item.id === 'main_product:song_only')).toBe(true);
  });

  it('charges the video package intro price for video_existing_song with no extras', () => {
    const selection: PricingSelection = {
      mainProduct: 'video_existing_song',
      videoSource: 'customer_photos',
      videoLength: 'short',
      videoFormat: 'landscape',
      subtitles: 'none',
      addons: [],
    };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.video_existing_song);
  });

  it('charges the full experience intro price for a 1-minute video_new_song', () => {
    const selection: PricingSelection = {
      mainProduct: 'video_new_song',
      songLength: 'short',
      videoSource: 'customer_photos',
      videoFormat: 'landscape',
      subtitles: 'none',
      addons: [],
    };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.video_new_song);
  });

  it('adds a medium-length surcharge of ₪190 with no year-end discount', () => {
    const selection: PricingSelection = {
      mainProduct: 'video_new_song',
      songLength: 'medium',
      videoSource: 'customer_photos',
      videoFormat: 'landscape',
      subtitles: 'none',
      addons: [],
    };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.video_new_song + 190);
    expect(breakdown.lineItems.some((item) => item.id === 'song_length:medium' && item.amount === 190)).toBe(
      true,
    );
  });

  it('adds a long-length surcharge of ₪290 with no year-end discount', () => {
    const selection: PricingSelection = {
      mainProduct: 'video_new_song',
      songLength: 'long',
      videoSource: 'customer_photos',
      videoFormat: 'landscape',
      subtitles: 'none',
      addons: [],
    };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.video_new_song + 290);
  });

  it('does not add a song_only surcharge for medium, long, or surprise lengths', () => {
    for (const songLength of ['medium', 'long', 'surprise'] as const) {
      const breakdown = calculatePriceBreakdown({
        mainProduct: 'song_only',
        songLength,
        addons: [],
      });

      expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only);
      expect(breakdown.lineItems.some((item) => item.id.startsWith('song_length:'))).toBe(false);
    }
  });

  it('adds video source, length, format and subtitle surcharges', () => {
    const selection: PricingSelection = {
      mainProduct: 'video_existing_song',
      videoSource: 'ai_only',
      videoLength: 'long',
      videoFormat: 'portrait',
      subtitles: 'selected',
      addons: [],
    };
    const breakdown = calculatePriceBreakdown(selection);

    const expectedTotal =
      MAIN_PRODUCT_INTRO_PRICES.video_existing_song +
      VIDEO_SOURCE_PRICES.ai_only.price +
      VIDEO_LENGTH_PRICES.long.price +
      VIDEO_FORMAT_PRICES.portrait.price +
      SUBTITLES_PRICES.selected.price;

    expect(breakdown.total).toBe(expectedTotal);
  });

  it('sums all requested addons exactly once, ignoring duplicates', () => {
    const selection: PricingSelection = {
      mainProduct: 'song_only',
      addons: ['extra_revision_round', 'extra_revision_round', 'separate_audio_file'],
    };
    const breakdown = calculatePriceBreakdown(selection);

    const expectedAddonsTotal =
      ADDON_CONFIG.extra_revision_round.price + ADDON_CONFIG.separate_audio_file.price;

    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only + expectedAddonsTotal);
  });

  it('adds the AI image fill addon for video products', () => {
    const selection: PricingSelection = {
      mainProduct: 'video_existing_song',
      videoSource: 'customer_photos',
      videoLength: 'short',
      videoFormat: 'landscape',
      subtitles: 'none',
      addons: ['ai_image_fill'],
    };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.video_existing_song + ADDON_CONFIG.ai_image_fill.price);
  });

  it('does not apply VAT, and leaves the discount at 0 without a coupon', () => {
    const selection: PricingSelection = { mainProduct: 'song_only', addons: [] };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.discount).toBe(0);
    expect(breakdown.couponCode).toBeUndefined();
    expect(breakdown.vatAmount).toBe(0);
    expect(breakdown.isEstimate).toBe(true);
  });

  it('applies a 20% discount for the BACKSTAGE coupon, ignoring letter case', () => {
    const selection: PricingSelection = { mainProduct: 'song_only', addons: [], couponCode: 'backstage' };
    const breakdown = calculatePriceBreakdown(selection);
    const discount = Math.round(MAIN_PRODUCT_INTRO_PRICES.song_only * 0.2);

    expect(breakdown.subtotal).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only);
    expect(breakdown.discount).toBe(discount);
    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only - discount);
    expect(breakdown.couponCode).toBe('BACKSTAGE');
  });

  it('applies a 50% discount for the ALMOGUSHI coupon, ignoring letter case', () => {
    const selection: PricingSelection = { mainProduct: 'song_only', addons: [], couponCode: 'almogushi' };
    const breakdown = calculatePriceBreakdown(selection);
    const discount = Math.round(MAIN_PRODUCT_INTRO_PRICES.song_only * 0.5);

    expect(breakdown.subtotal).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only);
    expect(breakdown.discount).toBe(discount);
    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only - discount);
    expect(breakdown.couponCode).toBe('ALMOGUSHI');
  });

  it.each(['benami-keren', 'omer-shneor', ' Elior-Lahav '])(
    'applies a 10%% discount for the partner coupon %s, ignoring letter case and spaces',
    (code) => {
      const selection: PricingSelection = { mainProduct: 'song_only', addons: [], couponCode: code };
      const breakdown = calculatePriceBreakdown(selection);
      const discount = Math.round(MAIN_PRODUCT_INTRO_PRICES.song_only * 0.1);

      expect(breakdown.discount).toBe(discount);
      expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only - discount);
      expect(breakdown.couponCode).toBe(code.trim().toUpperCase());
    },
  );

  it('ignores an unknown coupon code', () => {
    const selection: PricingSelection = { mainProduct: 'song_only', addons: [], couponCode: 'NOPE' };
    const breakdown = calculatePriceBreakdown(selection);

    expect(breakdown.discount).toBe(0);
    expect(breakdown.total).toBe(MAIN_PRODUCT_INTRO_PRICES.song_only);
    expect(breakdown.couponCode).toBeUndefined();
  });

  it('ignores unknown addon identifiers instead of throwing', () => {
    const selection = {
      mainProduct: 'song_only',
      addons: ['not_a_real_addon'],
    } as unknown as PricingSelection;

    expect(() => calculatePriceBreakdown(selection)).not.toThrow();
  });
});
