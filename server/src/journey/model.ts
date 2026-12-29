import {
  creators,
  eventKind,
  questionnaireRules,
  songLanguages,
} from "./questions";
export { eventKind } from "./questions";
import { couponDiscountAmount, resolveCoupon } from "../pricing/coupon.config";
import premium from "./premium.json";
import { z } from "zod";
import { calculatePriceBreakdown } from "../pricing/pricing.service";
import { attributionSchema } from "../schemas/attribution.schema";
import { validEmail } from "../utils/email.util";

const text = (n: number) => z.string().trim().max(n);
export const email = text(254).email().toLowerCase().refine(validEmail);
export const lead = z
  .object({
    request: z.string().uuid(),
    email,
    name: text(100).min(1),
    phone: text(20)
      .regex(/^[+() 0-9-]+$/)
      .refine((s) => s.replace(/\D/g, "").length >= 7),
    language: z.enum(["he", "en"]),
    experience: z.enum(["clips", "weddings"]),
    product: z.enum([
      "song_only",
      "video_existing_song",
      "video_new_song",
      "premium",
    ]),
    occasion: text(80).min(1),
    date: z.string().date().nullable(),
    duration: z.enum(["short", "medium", "long"]).nullable(),
    description: text(1000),
    coupon: text(40),
    consent: z.literal(true),
    attribution: attributionSchema.optional(),
  })
  .strict()
  .refine((x) => x.product === "premium" || x.duration !== null);
export function quote(x: z.infer<typeof lead>) {
  if (x.product === "premium") {
    const couponCode = resolveCoupon(x.coupon)?.code;
    return {
      total: premium.sale - couponDiscountAmount(premium.sale, couponCode),
      couponCode,
    };
  }
  return calculatePriceBreakdown({
    mainProduct: x.product,
    songLength: "short",
    videoLength: "short",
    videoSource: "customer_photos",
    addons: [],
    couponCode: x.coupon,
  });
}
export const details = z
  .object({
    title: text(100).optional(),
    creator: z.enum(creators).optional(),
    songLanguage: z.enum(songLanguages).optional(),
    sceneIdeas: text(2000).optional(),
    relation: text(120).optional(),
    customStyle: text(120).optional(),
    videoReviewed: z.boolean().optional(),
    story: text(8000),
    people: text(500),
    personName: text(80).optional(),
    partner1Name: text(80).optional(),
    partner2Name: text(80).optional(),
    pronunciation: text(200).optional(),
    age: text(20).optional(),
    yearsTogether: text(40).optional(),
    about1: text(1200).optional(),
    about2: text(1200).optional(),
    passions: text(2000).optional(),
    occasionWhy: text(2000).optional(),
    howMet: text(2000).optional(),
    lifeTogether: text(2000).optional(),
    loveAbout: text(2000).optional(),
    familyCircle: text(500).optional(),
    dreams: text(2000).optional(),
    dailyLife: text(2000).optional(),
    catchphrase: text(500).optional(),
    thisYear: text(2000).optional(),
    yearsChanged: text(2000).optional(),
    growingNow: text(2000).optional(),
    nicknames: text(200).optional(),
    pet: text(200).optional(),
    proposal: text(2000).optional(),
    memorable: text(2000).optional(),
    songMoment: text(2000).optional(),
    complement: text(2000).optional(),
    wish: text(2000).optional(),
    mood: z.enum(["funny", "emotional", "mix", "party"]).optional(),
    addressAs: z.enum(["male", "female", "plural"]).optional(),
    peopleToMention: text(500).optional(),
    instructions: text(3000),
    song: text(500),
    photoOrder: z.array(z.string().uuid()).max(120).optional(),
    genres: z.array(text(60)).max(11),
    voice: z.enum(["male", "female", "both", "surprise"]).optional(),
    format: z.enum([
      "landscape",
      "portrait",
      "portrait_3_4",
      "classic",
      "square",
    ]),
    subtitles: z.enum(["none", "selected", "full"]),
    captionColor: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional(),
    highlightColor: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional(),
    karaoke: z.enum(["off", "word", "surround"]).optional(),
    rights: z.boolean(),
    date: z.string().date().nullable(),
  })
  .strict();
import quantities from "./quantities.json";
export { quantities };
export interface Project {
  email?: string;
  id: string;
  product: string;
  duration: keyof typeof quantities;
  status: string;
  occasion?: string;
}
function filled(value: unknown) {
  return typeof value === "string" && !!value.trim();
}
function coupleEvent(kind: string) {
  return kind === "wedding" || kind === "anniversary";
}
function namesReady(d: z.infer<typeof details> | undefined, kind: string) {
  if (coupleEvent(kind))
    return (
      (filled(d?.partner1Name) && filled(d?.partner2Name)) ||
      (d?.partner1Name === undefined &&
        d?.partner2Name === undefined &&
        filled(d?.people))
    );
  return filled(d?.personName) || filled(d?.people);
}
/** The people the project is for, as shown to photo contributors. */
export function recipients(p: Pick<Project, "occasion">, data: unknown) {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const name = (value: unknown) =>
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const people = name(d.people);
  if (coupleEvent(eventKind(p.occasion))) {
    const partners = [name(d.partner1Name), name(d.partner2Name)].filter(Boolean);
    if (partners.length) return partners;
    return people
      .split(/\s*(?:&|\/|,)\s*|\s+ו\s+/)
      .map(name)
      .filter(Boolean);
  }
  const person = name(d.personName) || name(people.split(" · ")[0]);
  return person ? [person] : [];
}
export function limits(p: Project) {
  if (p.product === "song_only") return null;
  return p.product === "premium" ? premium.photos : quantities[p.duration];
}
export function missing(p: Project, data: unknown, count: number) {
  const d = details.safeParse(data).data,
    q = limits(p),
    writingSong = p.product !== "video_existing_song",
    kind = eventKind(p.occasion),
    rules = questionnaireRules(kind, p.product, d?.creator);
  return [
    !d?.creator && "creator",
    rules.relation && !filled(d?.relation) && "relation",
    p.product !== "video_existing_song" && !d?.genres.some(Boolean) && "genres",
    p.product !== "video_existing_song" && !d?.voice && "voice",
    p.product !== "video_existing_song" &&
      d?.genres.every((g) => g === "אחר") &&
      d.genres.length > 0 &&
      !d.customStyle &&
      "customStyle",
    !namesReady(d, kind) && "people",
    ...new Set(
      rules.fields
        .filter((key) => !filled(d?.[key]))
        .map((key) => (key === "about1" || key === "about2" ? "about" : key)),
    ),
    rules.age && !filled(d?.age) && "age",
    rules.years && !filled(d?.yearsTogether) && "yearsTogether",
    rules.address && !d?.addressAs && "addressAs",
    writingSong && !d?.mood && "mood",
    writingSong && !d?.songLanguage && "songLanguage",
    p.product === "video_existing_song" && !d?.song && "song",
    !d?.rights && "rights",
    q && count < q.min && "photos",
  ].filter(Boolean);
}
