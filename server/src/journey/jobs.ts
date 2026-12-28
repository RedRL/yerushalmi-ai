import { env } from "../config/env";
import { db } from "./db";
import { storage } from "./storage";
import { limits } from "./model";

const labels: Record<string, string[]> = {
  song_only: ["שיר אישי", "Personal song"],
  video_new_song: ["שיר וקליפ", "Song and video"],
  video_existing_song: ["קליפ לשיר קיים", "Video for an existing song"],
  premium: ["פרימיום", "Premium"],
};
const creators: Record<string, string> = {
  self: "לעצמם / בני הזוג",
  partner: "בן או בת זוג",
  parents: "הורים",
  children: "ילדים",
  friends: "חברים",
  family: "משפחה",
  other: "אחר",
};
function questionnaire(data: Record<string, unknown> | undefined) {
  if (!data) return "";
  const line = (label: string, value: unknown) =>
    typeof value === "string" && value.trim()
      ? label + ": " + value.trim()
      : "";
  return [
    line("מי מכין", creators[String(data.creator || "")] || data.creator),
    line("קשר", data.relation),
    line("שמות", data.people),
    line("שם", data.personName),
    line("בן/בת זוג 1", data.partner1Name),
    line("בן/בת זוג 2", data.partner2Name),
    line("הגייה", data.pronunciation),
    line("גיל", data.age),
    line("שנים יחד", data.yearsTogether),
    line("על האדם / בן הזוג הראשון", data.about1),
    line("על בן/בת הזוג השני/ה", data.about2),
    line("מה אוהבים לעשות", data.passions),
    line("האירוע ומשמעותו", data.occasionWhy),
    line("איך הכירו", data.howMet),
    line("החיים המשותפים", data.lifeTogether),
    line("מה אוהבים זה אצל זה", data.loveAbout),
    line("אנשים קרובים", data.familyCircle),
    line("חלום או מה שחשוב עכשיו", data.dreams),
    line("עבודה, לימודים ויום רגיל", data.dailyLife),
    line("משפט או ביטוי אופייני", data.catchphrase),
    line("מה מיוחד השנה", data.thisYear),
    line("מה השתנה לאורך השנים", data.yearsChanged),
    line("בגרות בתקופה הזו", data.growingNow),
    line("פנייה בשיר", data.addressAs),
    line("אופי השיר", data.mood),
    line("כינויים, ביטויים ובדיחות", data.nicknames),
    line("חיית מחמד", data.pet),
    line("הצעת נישואים", data.proposal),
    line("רגע בלתי נשכח", data.memorable),
    line("רגע מהסיפור", data.songMoment),
    line("איך הם משלימים זה את זה", data.complement),
    line("מסר או ברכה", data.wish),
    line("להזכיר", data.peopleToMention),
    line("סיפור", data.story),
    line("בקשות", data.instructions),
    line("סגנונות", Array.isArray(data.genres) ? data.genres.join(", ") : ""),
    line("סגנון אחר", data.customStyle),
    line("קול", data.voice),
    line("שיר", data.song),
    line(
      "שפת השיר",
      data.songLanguage === "en"
        ? "אנגלית"
        : data.songLanguage === "he"
          ? "עברית"
          : "",
    ),
    line("רעיונות לסצנות בפרימיום", data.sceneIdeas),
  ]
    .filter(Boolean)
    .join("\n");
}
export async function drain() {
  if (!process.env.JOURNEY_DATABASE_URL) return;
  try {
    const mail =
      env.isProduction &&
      env.isEmailConfigured &&
      process.env.JOURNEY_MAIL === "enabled";
    const { rows } = await db.query(
      `update journey.jobs set due=now()+interval '5 minutes', attempts=attempts+1 where id in
 (select id from journey.jobs where due<=now() and attempts<12 and (kind='delete' or $1) order by due limit 8 for update skip locked) returning *`,
      [mail],
    );
    for (const job of rows) {
      try {
        if (job.kind === "delete") await storage.remove(job.object_key);
        else {
          const p = (
            await db.query("select * from journey.projects where id=$1", [
              job.project,
            ])
          ).rows[0];
          const customer = job.kind === "customer",
            en = customer && p.language === "en",
            q = limits(p);
          const t = (he: string, english: string) => (en ? english : he);
          const subject =
            (job.kind === "ready"
              ? "הטופס הוגש"
              : t("קיבלנו את הבקשה", "Inquiry received")) +
            " #" +
            p.reference;
          const details =
            job.kind === "ready"
              ? (
                  await db.query(
                    "select data from journey.details where project=$1",
                    [p.id],
                  )
                ).rows[0]?.data
              : undefined;
          const arranged =
            job.kind === "ready" && q
              ? (
                  await db.query(
                    "select ph.filename,ph.id from journey.details d cross join lateral jsonb_array_elements_text(d.data->'photoOrder') with ordinality as seq(photo,n) join journey.photos ph on ph.project=d.project and ph.id=seq.photo::uuid where d.project=$1 order by seq.n",
                    [p.id],
                  )
                ).rows
              : [];
          const text = [
            customer
              ? t("שלום ", "Hello ") + p.name
              : [p.name, p.phone, p.email].join(" · "),
            subject,
            labels[p.product][+en],
            p.occasion === "wedding" ? t("חתונה", "Wedding") : p.occasion,
            p.event_date?.toLocaleDateString("sv-SE"),
            p.product === "song_only"
              ? ""
              : t("אורך הקליפ כ־2–3 דקות", "Video length about 2–3 minutes"),
            p.description,
            job.kind === "ready" && questionnaire(details),
            job.kind === "ready" &&
              q &&
              "תמונות שהתקבלו · " +
                (
                  await db.query(
                    "select count(*) n from journey.photos where project=$1",
                    [p.id],
                  )
                ).rows[0].n,
            job.kind === "ready" &&
              q &&
              (arranged.length
                ? "סדר יחסי שבחר הלקוח (שאר התמונות לבחירתנו)"
                : "סדר התמונות לבחירתנו"),
            ...arranged.map(
              (ph, i) => i + 1 + ". " + ph.filename + " · " + ph.id,
            ),
            p.coupon && t("קופון ", "Coupon ") + p.coupon,
            t("מחיר ", "Price ") + "₪" + p.estimate,
            q &&
              t("מומלץ להעלות תמונות בטווח ", "Recommended photo count ") +
                "\u2066" +
                q.range +
                "\u2069 · " +
                t("מינימום ", "Minimum ") +
                q.min +
                " · " +
                t("מקסימום ", "Maximum ") +
                q.max,
            p.product === "premium" &&
              t(
                "את התמונות נשלב בעיקר בפזמונים. בבתי השיר ניצור עלילה בכיכובכם לפי מילות השיר.",
                "Your photos will appear mainly in the choruses. In the verses, we’ll create a story starring you based on the lyrics.",
              ),
            customer &&
              q &&
              t(
                "אפשר לשלוח למשפחה ולחברים קישור לאיסוף תמונות באזור האישי.",
                "Invite friends and family to contribute photos from your project.",
              ),
            customer &&
              t(
                "לשינויים ולבקשות מיוחדות אפשר לפנות אלינו בכתב או בשיחת הטלפון. נתחיל רק אחרי קבלת החומרים, אישור שלנו ותשלום מלא. לכניסה עם קוד במייל",
                "For changes or special requests, write to us or mention them during our call. Production starts after we receive the materials, approve the project and receive full payment. Sign in with an email code",
              ),
            customer && env.clientOrigins[0] + "/" + p.experience + "/projects",
            customer && "info@yerushalmi.ai",
          ]
            .filter(Boolean)
            .join("\n");
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + env.resendApiKey,
              "Content-Type": "application/json",
              "Idempotency-Key": job.id,
            },
            body: JSON.stringify({
              from: env.emailFrom,
              to: [customer ? p.email : env.contactEmail],
              subject,
              text,
            }),
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok) throw Error();
        }
        await db.query("delete from journey.jobs where id=$1", [job.id]);
      } catch {
        console.error("Project notification or cleanup pending retry");
      }
    }
  } catch {
    console.error("Project queue unavailable");
  }
}
