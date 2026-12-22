import { z } from 'zod';

const token = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes('@') && !/[\r\n]/.test(value), 'Invalid attribution value');

const clickId = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._~-]{8,200}$/);

export const attributionSchema = z
  .object({
    pagePath: z.string().trim().regex(/^\/(clips|weddings)(\/(terms|privacy))?$/),
    landingPath: z.string().trim().regex(/^\/(clips|weddings)(\/(terms|privacy))?$/).optional(),
    locale: z.enum(['he', 'en']).optional(),
    utmSource: token(80).optional(),
    utmMedium: token(80).optional(),
    utmCampaign: token(120).optional(),
    utmContent: token(120).optional(),
    utmTerm: token(120).optional(),
    gclid: clickId.optional(),
    fbclid: clickId.optional(),
    wbraid: clickId.optional(),
    gbraid: clickId.optional(),
  })
  .strict();

export type AttributionInput = z.infer<typeof attributionSchema>;
