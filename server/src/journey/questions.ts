export function eventKind(occasion?: string) {
  const raw = (occasion || "").trim();
  const lower = raw.toLowerCase();
  if (raw === "wedding" || raw === "חתונה" || lower === "wedding")
    return "wedding";
  if (
    raw === "anniversary" ||
    raw === "יום נישואין" ||
    raw === "יום נישואים" ||
    lower === "anniversary"
  )
    return "anniversary";
  if (
    raw === "birthday" ||
    raw === "יום הולדת" ||
    raw === "יומולדת" ||
    lower === "birthday"
  )
    return "birthday";
  if (
    raw === "bar_mitzvah" ||
    raw === "בר מצווה" ||
    raw === "בר-מצווה" ||
    /bar[\s-]?mitzvah/.test(lower)
  )
    return "bar_mitzvah";
  if (
    raw === "bat_mitzvah" ||
    raw === "בת מצווה" ||
    raw === "בת-מצווה" ||
    /bat[\s-]?mitzvah/.test(lower)
  )
    return "bat_mitzvah";
  if (
    raw === "just_because" ||
    ["סתם ככה", "סתם ככה, בלי סיבה מיוחדת"].includes(raw) ||
    ["just because", "just because, no special reason"].includes(lower)
  )
    return "just_because";
  return "other";
}

export const creators = [
  "self",
  "partner",
  "parents",
  "children",
  "family",
  "friends",
  "other",
] as const;
export const songLanguages = ["he", "en"] as const;
export type EventKind = ReturnType<typeof eventKind>;
const stories = {
  wedding: ["about1", "about2", "howMet", "lifeTogether", "story"],
  anniversary: ["about1", "about2", "howMet", "story", "lifeTogether"],
  birthday: ["about1", "passions", "story", "wish"],
  bar_mitzvah: ["about1", "passions", "story", "wish"],
  bat_mitzvah: ["about1", "passions", "story", "wish"],
  just_because: ["about1", "story", "wish"],
  other: ["occasionWhy", "about1", "story", "wish"],
} as const;
export type StoryKey = (typeof stories)[EventKind][number];
export function questionnaireRules(
  kind: EventKind,
  product: string,
  creator?: string,
) {
  const song = product !== "video_existing_song";
  return {
    relation:
      song &&
      (creator === "other" ||
        (kind === "just_because" &&
          !!creator &&
          !["self", "partner", "parents", "children"].includes(creator))),
    age: song && kind === "birthday",
    years: song && kind === "anniversary",
    address: song && ["birthday", "just_because", "other"].includes(kind),
    fields: song ? stories[kind] : [],
  };
}
