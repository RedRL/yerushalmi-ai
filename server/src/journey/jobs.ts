import { staffConfig } from "./production";
import { env } from "../config/env";
import { db as productionDb } from "./db";
import { storage } from "./storage";
import { limits } from "./model";
import { localPilot } from "./pilot";
import { currentLoginCode } from "./codes";
import { journeyMail } from "./mail-html";
import { parseEmailFromHeader } from "../utils/email-from.util";

let running = false;
export async function drain() {
  if (running) return;
  running = true;
  try {
    await processBatch();
  } finally {
    running = false;
  }
}

interface LocalQueue {
  db: Pick<typeof productionDb, "query">;
  archiveOrigin: string;
}

/** Runs the production delivery path against a local development database. */
export function localDrain(queue: LocalQueue) {
  if (env.isProduction) throw Error("Development only");
  let busy: Promise<void> | undefined;
  let again = false;
  return async function run() {
    if (busy) {
      again = true;
      return busy;
    }
    busy = (async () => {
      do {
        again = false;
        await processBatch(queue);
      } while (again);
    })().finally(() => {
      busy = undefined;
    });
    return busy;
  };
}

async function processBatch(development?: LocalQueue) {
  const db = development?.db ?? productionDb;
  if (
    !development &&
    (!env.isProduction ||
      !process.env.JOURNEY_DATABASE_URL ||
      !["pilot", "public"].includes(process.env.JOURNEY_RELEASE ?? ""))
  )
    return;
  const pilot = env.isProduction && process.env.JOURNEY_RELEASE === "pilot";
  const pilotEmail = process.env.JOURNEY_PILOT_EMAIL?.trim().toLowerCase();
  if (pilot && !pilotEmail) return;
  const local = pilot ? localPilot() : undefined;
  try {
    const mail =
      (env.isProduction || !!development) &&
      env.isEmailConfigured &&
      process.env.JOURNEY_MAIL === "enabled";
    const { rows } = await db.query(
      `update journey.jobs set due=now()+interval '5 minutes', attempts=attempts+1 where id in
 (select id from journey.jobs where due<=now() and attempts<12 and ((kind='delete' and $2) or (kind<>'delete' and $1 and ($3::text is null or project in(select id from journey.projects where email=$3 or created_at >= $4::timestamptz)))) order by due limit 8 for update skip locked) returning *`,
      [
        mail,
        !!development || (process.env.PROJECT_STORAGE === "r2" && !pilot),
        pilot ? pilotEmail : null,
        local?.since ?? null,
      ],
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
          if (pilot && p.email !== pilotEmail &&
              !(local && new Date(p.created_at).getTime() >= Date.parse(local.since))) throw Error();
          const staff = development ? { origin: development.archiveOrigin } : staffConfig();
          const submitted = job.kind === "submitted",
            customer = job.kind === "customer" || submitted,
            en = customer && p.language === "en",
            q = limits(p);
          const t = (he: string, english: string) => (en ? english : he);
          const subject =
            (submitted
              ? t("קיבלנו את החומרים", "Materials received")
              : job.kind === "ready"
                ? "הטופס הוגש"
                : job.kind === "business"
                  ? "פנייה חדשה"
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
                    "select ph.filename,ph.id,ph.note,ph.contributor,ph.shared from journey.details d cross join lateral jsonb_array_elements_text(d.data->'photoOrder') with ordinality as seq(photo,n) join journey.photos ph on ph.project=d.project and ph.id=seq.photo::uuid where d.project=$1 order by seq.n",
                    [p.id],
                  )
                ).rows
              : [];
          const portal = (local ? 'http://localhost:4222' : env.clientOrigins[0]) + "/" + p.experience + "/projects";
          const archive = job.kind === 'ready' && staff ? staff.origin + "/api/production/" + job.project + ".zip" : '';
          const photoCount = job.kind === "ready" && q
            ? Number((await db.query("select count(*) n from journey.photos where project=$1", [p.id])).rows[0].n)
            : undefined;
          const signInCode = job.kind === "customer" ? await currentLoginCode(db, String(p.email)) : "";
          const { html, text } = journeyMail({ kind: job.kind, subject, project: p, limits: q, portal, archive, details, photoCount, arranged, signInCode });
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + env.resendApiKey,
              "Content-Type": "application/json",
              "Idempotency-Key": job.id,
            },
            body: JSON.stringify({
              from: env.emailFrom,
              to: [customer ? p.email : pilot && !local ? pilotEmail : env.contactEmail],
              reply_to: customer ? parseEmailFromHeader(env.emailFrom) : p.email,
              ...(customer ? { headers: { "Auto-Submitted": "auto-generated" } } : {}),
              subject,
              html,
              text,
            }),
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok) throw Error();
          const delivery = (await response.json?.().catch(() => undefined)) as
            { id?: unknown } | undefined;
          if (
            typeof delivery?.id === "string" &&
            /^[a-f0-9-]{36}$/i.test(delivery.id)
          )
            console.info("Resend accepted journey message", {
              id: delivery.id,
              job: job.id,
              kind: job.kind,
            });
        }
        await db.query("delete from journey.jobs where id=$1", [job.id]);
      } catch {
        console.error(
          job.attempts >= 12
            ? "Journey job exhausted"
            : "Project notification or cleanup pending retry",
          { job: job.id, kind: job.kind, attempt: job.attempts },
        );
      }
    }
  } catch {
    console.error("Project queue unavailable");
  }
}
