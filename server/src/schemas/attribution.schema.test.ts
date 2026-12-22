import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAIN_PRODUCT_INTRO_PRICES } from '../pricing/pricing.config';
import { contactMessageSchema } from './contact.schema';
import { inquirySchema } from './inquiry.schema';

describe('attribution on lead records', () => {
  const baseInquiry = {
    contact: { name: 'משה כהן', phone: '0501234567', email: 'test@example.com' },
    mainProduct: 'song_only' as const,
    song: { vocalist: 'female' as const, style: 'פופ' },
    projectDetails: {
      personName: 'דוד',
      occasion: 'יום הולדת',
      eventDate: '2099-09-15',
      story: 'זהו סיפור ארוך מספיק לבדיקה',
    },
    consents: { mediaRights: true as const, contactPermission: true as const, termsAccepted: true as const },
  };

  it('accepts an inquiry without attribution', () => {
    expect(inquirySchema.safeParse(baseInquiry).success).toBe(true);
  });

  it('accepts page, campaign, and click identifiers and rejects personal data', () => {
    const accepted = inquirySchema.safeParse({
      ...baseInquiry,
      attribution: {
        pagePath: '/weddings',
        landingPath: '/clips',
        locale: 'he',
        utmSource: 'instagram',
        utmMedium: 'paid',
        utmCampaign: 'spring',
        gclid: 'abcDEF123456',
      },
    });
    expect(accepted.success).toBe(true);

    const rejected = inquirySchema.safeParse({
      ...baseInquiry,
      attribution: { pagePath: '/weddings', utmSource: 'person@example.com' },
    });
    expect(rejected.success).toBe(false);
  });

  it('accepts a contact message with or without attribution', () => {
    const message = {
      name: 'דנה',
      phone: '0501234567',
      email: 'dana@example.com',
      message: 'אשמח לפרטים',
    };
    expect(contactMessageSchema.safeParse(message).success).toBe(true);
    expect(
      contactMessageSchema.safeParse({ ...message, attribution: { pagePath: '/clips', locale: 'en' } }).success,
    ).toBe(true);
    expect(
      contactMessageSchema.safeParse({ ...message, attribution: { pagePath: '/clips', story: 'secret' } }).success,
    ).toBe(false);
  });
});

describe('JSON-LD prices', () => {
  it('matches the live ILS package prices', () => {
    const html = readFileSync(new URL('../../../client/src/index.html', import.meta.url), 'utf8');
    const prices = [...html.matchAll(/"price": "(\d+)"/g)].map((match) => Number(match[1]));
    expect(prices).toEqual([
      MAIN_PRODUCT_INTRO_PRICES.song_only,
      MAIN_PRODUCT_INTRO_PRICES.video_existing_song,
      MAIN_PRODUCT_INTRO_PRICES.video_new_song,
    ]);
  });
});
