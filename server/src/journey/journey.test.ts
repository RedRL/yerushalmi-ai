import { it, expect, vi, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { AddressInfo } from "node:net";
import sharp from "sharp";
import { createApp } from "../app";
import { env } from "../config/env";
import { lead, quote, limits, missing, recipients } from "./model";
import { storage } from "./storage";

const sql = new PGlite();
function client(c: any) {
  return {
    query: async (s: string, args?: unknown[]) => {
      const r = await c.query(s, args);
      return { ...r, rowCount: r.affectedRows || r.rows.length };
    },
  };
}
vi.mock("./db", () => ({
  db: {
    query: (statement: string, args?: unknown[]) =>
      client(sql).query(statement, args),
  },
  transaction: (fn: any) => sql.transaction((tx) => fn(client(tx))),
}));
vi.mock("./jobs", () => ({ drain: vi.fn() }));
const owner = randomUUID(),
  other = randomUUID();
vi.mock("./auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./auth")>();
  return {
    ...actual,
    user: async (req: any) => {
      if (!req.headers.account) throw new actual.Failure(401);
      return req.headers.account === "owner"
        ? { id: owner, email: "a@example.test" }
        : { id: other, email: "b@example.test" };
    },
  };
});
const server = createApp().listen(0, "127.0.0.1");
beforeAll(async () => {
  await sql.exec(
    "create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);",
  );
  await sql.exec(readFileSync("migrations/001_projects.sql", "utf8"));
  await sql.exec(readFileSync("migrations/004_submission_receipt.sql", "utf8"));
  await sql.exec(readFileSync("migrations/005_login_codes.sql", "utf8"));
  await sql.exec(readFileSync("migrations/006_random_reference.sql", "utf8"));
  await sql.exec(readFileSync("migrations/007_journey_milestones.sql", "utf8"));
  await sql.query("insert into auth.users values($1),($2)", [owner, other]);
  await sql.exec(
    "create role journey_server login noinherit connection limit 12;",
  );
  await sql.exec(readFileSync("dev/setup-journey-role.sql", "utf8"));
  await sql.exec(
    "revoke delete on journey.links, journey.details from journey_server;",
  );
  await sql.exec(readFileSync("migrations/003_draft_delete.sql", "utf8"));
  await sql.exec("set role journey_server;");
}, 30000);
afterAll(async () => {
  server.close();
  await sql.close();
});
async function post(path: string, data: object, account = "", bytes?: Buffer, pilotKey = "") {
  const r = await fetch(
    "http://127.0.0.1:" +
      (server.address() as AddressInfo).port +
      "/api/" +
      path,
    {
      method: "POST",
      headers: {
        origin: env.clientOrigins[0],
        "x-journey": "1",
        "x-local-pilot": pilotKey,
        account,
        "content-type": bytes ? "application/octet-stream" : "application/json",
        ...(bytes
          ? { "x-photo": Buffer.from(JSON.stringify(data)).toString("base64") }
          : {}),
      },
      body: bytes ? new Uint8Array(bytes) : JSON.stringify(data),
    },
  );
  if (!r.ok) return r.status;
  return r.json();
}
const input = {
  request: randomUUID(),
  name: "Test",
  phone: "0500000000",
  email: "a@example.test",
  consent: true,
  language: "he",
  experience: "clips",
  product: "video_new_song",
  occasion: "test",
  date: null,
  duration: "short",
  description: "",
  coupon: "BACKSTAGE",
};
it("prices each experience and duration, applies coupons to Premium sale prices", () => {
  for (const experience of ["clips", "weddings"])
    for (const product of [
      "song_only",
      "video_new_song",
      "video_existing_song",
      "premium",
    ])
      for (const duration of ["short", "medium", "long"]) {
        const x = lead.parse({ ...input, experience, product, duration });
        const amount = quote(x).total;
        expect(amount).toBe(quote({ ...x, duration: "short" }).total);
        if (product === "premium") {
          expect(quote(x)).toMatchObject({
            total: 1104,
            couponCode: "BACKSTAGE",
          });
          expect(quote({ ...x, coupon: "INVALID" }).total).toBe(1380);
        }
        expect(amount).toBeLessThan(quote({ ...x, coupon: "" }).total);
      }
  expect(lead.safeParse({ ...input, estimate: 1 }).success).toBe(false);
});
it("picks the relevant recipients for photo contributors", () => {
  const names = { people: "x", personName: " נועה ", partner1Name: "דנה", partner2Name: "יוסי" };
  expect(recipients({ occasion: "birthday" }, names)).toEqual(["נועה"]);
  expect(recipients({ occasion: "wedding" }, names)).toEqual(["דנה", "יוסי"]);
  expect(recipients({ occasion: "anniversary" }, { partner1Name: "דנה", partner2Name: "" })).toEqual(["דנה"]);
  expect(recipients({ occasion: "wedding" }, { people: "דנה & יוסי" })).toEqual(["דנה", "יוסי"]);
  expect(recipients({ occasion: "birthday" }, { people: "נועה · אמא", personName: null })).toEqual(["נועה"]);
  expect(recipients({ occasion: "birthday" }, undefined)).toEqual([]);
});
it("requires minimum only for final submission", () => {
  const d = {
    songLanguage: "he",
    creator: "friends",
    videoReviewed: true,
    people: "a",
    about1: "מצחיק ואוהב מוזיקה",
    passions: "מוזיקה וטיולים",
    occasionWhy: "סתם כדי לשמח",
    story: "b",
    memorable: "רגע קטן",
    wish: "תודה על הכול",
    mood: "mix",
    addressAs: "male",
    instructions: "",
    song: "",
    genres: ["פופ"],
    voice: "both",
    format: "landscape",
    subtitles: "none",
    rights: true,
    date: null,
  };
  for (const duration of ["short", "medium", "long"] as const) {
    const p = {
      id: owner,
      product: "video_new_song",
      duration,
      status: "inquiry",
    };
    const min = limits(p)!.min!;
    expect(missing(p, d, min - 1)).toEqual(["photos"]);
    expect(missing(p, d, min)).toEqual([]);
    expect(missing(p, { ...d, videoReviewed: false }, min)).toEqual([]);
    expect(missing(p, { ...d, genres: ["אחר", "רוק"] }, min)).toEqual([]);
    expect(missing(p, { ...d, genres: [], voice: undefined }, min)).toEqual([
      "genres",
      "voice",
    ]);
    expect(missing(p, { ...d, genres: ["אחר"] }, min)).toContain("customStyle");
  }
});
it("requires partner details before a wedding song can be written", () => {
  const p = {
    id: owner,
    product: "song_only",
    duration: "medium",
    status: "inquiry",
    occasion: "wedding",
  };
  const d = {
    songLanguage: "he",
    creator: "self",
    people: "דנה & יוסי",
    partner1Name: "דנה",
    partner2Name: "יוסי",
    about1: "אוהבת ים",
    about2: "מנגן בגיטרה",
    howMet: "הכירו בצבא",
    lifeTogether: "מטיילים יחד",
    loveAbout: "הסבלנות וההומור",
    story: "הרגע שבו ידענו",
    memorable: "שבת בבוקר במטבח",
    wish: "שתמשיכו לבחור זה בזה",
    mood: "emotional",
    instructions: "",
    song: "",
    genres: ["פופ"],
    voice: "both",
    format: "landscape",
    subtitles: "none",
    rights: true,
    date: null,
  };
  expect(missing(p, d, 0)).toEqual([]);
  expect(missing(p, { ...d, about2: "" }, 0)).toContain("about");
  expect(missing(p, { ...d, howMet: "" }, 0)).toContain("howMet");
  expect(missing(p, { ...d, lifeTogether: "" }, 0)).toContain("lifeTogether");
  expect(
    missing(
      { ...p, occasion: "anniversary" },
      { ...d, yearsTogether: "10", howMet: "" },
      0,
    ),
  ).toContain("howMet");
  expect(
    missing(p, { ...d, loveAbout: "", memorable: "", wish: "" }, 0),
  ).toEqual([]);
  expect(missing(p, { ...d, mood: undefined }, 0)).toContain("mood");
  expect(
    missing(
      { ...p, occasion: "birthday" },
      {
        ...d,
        personName: "נועה",
        about1: "",
        passions: "ים",
        age: "30",
        addressAs: "female",
        partner1Name: undefined,
        partner2Name: undefined,
        howMet: undefined,
        lifeTogether: undefined,
      },
      0,
    ),
  ).toContain("about");
  expect(
    missing(
      { ...p, occasion: "birthday" },
      {
        ...d,
        personName: "נועה",
        about1: "מצחיקה וחמה",
        passions: "",
        age: "30",
        addressAs: "female",
      },
      0,
    ),
  ).toContain("passions");
  expect(
    missing(
      { ...p, occasion: "bar_mitzvah" },
      {
        ...d,
        personName: "איתי",
        about1: "חייכן",
        passions: "כדורגל",
        age: "",
        addressAs: undefined,
        howMet: undefined,
        lifeTogether: undefined,
      },
      0,
    ),
  ).not.toContain("age");
  expect(missing(p, { ...d, story: "" }, 0)).toContain("story");
  expect(
    missing(
      p,
      {
        ...d,
        songLanguage: "he",
        creator: "friends",
        story: "",
        songMoment: "",
        complement: "",
      },
      0,
    ),
  ).toEqual(["story"]);
  expect(
    missing(
      { ...p, product: "video_existing_song" } as Parameters<typeof missing>[0],
      {
        ...d,
        about1: "",
        about2: "",
        howMet: "",
        lifeTogether: "",
        loveAbout: "",
        memorable: "",
        wish: "",
        mood: undefined,
        song: "Song by Artist",
      },
      90,
    ),
  ).toEqual([]);
  expect(
    missing(
      { ...p, product: "video_existing_song" } as Parameters<typeof missing>[0],
      {
        ...d,
        mood: undefined,
        song: "Song by Artist",
      },
      90,
    ),
  ).toEqual([]);
});
it("persists once, enforces ownership, version, link scope, real image bytes and quota", async () => {
  const a = await post("inquiries", input);
  expect(String(a.reference)).toMatch(/^\d{5}$/);
  expect(a.created).toBe(true);
  expect((await post("inquiries", input)).created).toBe(false);
  expect((await sql.query("select * from journey.jobs")).rows.length).toBe(2);
  expect(await post("projects", {})).toBe(401);
  expect(await post("projects", {}, "other")).toEqual([]);
  const [{ id }] = await post("projects", {}, "owner");
  expect(await post("photos", { id }, "other")).toBe(404);
  expect(await post("finish", { id, version: 0 }, "owner")).toBe(409);
  const data = {
    songLanguage: "he",
    creator: "friends",
    videoReviewed: true,
    people: "a",
    about1: "מצחיק ואוהב מוזיקה",
    passions: "מוזיקה וטיולים",
    occasionWhy: "סתם כדי לשמח",
    story: "b",
    memorable: "רגע קטן",
    wish: "תודה על הכול",
    mood: "mix",
    addressAs: "male",
    instructions: "",
    song: "",
    genres: ["פופ"],
    voice: "both",
    format: "landscape",
    subtitles: "none",
    rights: true,
    date: null,
  };
  expect((await post("save", { id, version: 0, data }, "owner")).version).toBe(
    1,
  );
  expect(await post("save", { id, version: 0, data }, "owner")).toBe(409);
  const first = await post("link", { id }, "owner");
  expect((await post("projects", {}, "owner"))[0].token).toBe(first.token);
  const { token } = await post("link", { id }, "owner");
  expect(await post("collection", first)).toBe(403);
  expect(await post("photos", { token })).toBe(401);
  const meta = {
    token,
    filename: "fake.jpg",
    rights: true,
    note: "",
    contributor: "guest",
  };
  expect(await post("photo", meta, "", Buffer.from("....ftypmp42video"))).toBe(
    415,
  );
  expect(
    await post("photo", meta, "", Buffer.alloc(15 * 1024 * 1024 + 1)),
  ).toBe(413);
  const png = await sharp({
    create: { width: 5, height: 5, channels: 3, background: "black" },
  })
    .png()
    .toBuffer();
  await Promise.all([
    post("photo", meta, "", png),
    post("photo", meta, "", png),
  ]);
  const photos = (await post("photos", { id }, "owner")).photos;
  expect(photos).toHaveLength(1);
  expect(photos[0].shared).toBe(true);
  expect((await post("photos", { id }, "owner")).photo_started_at).toBeTruthy();
  const stored = (
    await sql.query("select object_key from journey.photos where id=$1", [photos[0].id])
  ).rows[0] as { object_key: string };
  expect((await storage.get(stored.object_key)).length).toBeGreaterThan(0);
  expect(
    (
      await sql.query(
        "select 1 from journey.jobs where kind='delete' and object_key=$1",
        [stored.object_key],
      )
    ).rows,
  ).toHaveLength(0);
  const previews = await post("previews", { id, photos: [photos[0].id, randomUUID()] }, "owner");
  expect(Object.keys(previews)).toEqual([photos[0].id]);
  expect((await sharp(Buffer.from(previews[photos[0].id], "base64")).metadata()).format).toBe("jpeg");
  expect(await post("previews", { id, photos: [photos[0].id] }, "other")).toBe(404);
  expect(await post("collection", { token })).toEqual({
    valid: true, saved: 1, max: 90, remaining: 89,
    limits: { min: 50, range: "55–75", max: 90 },
    recipients: ["a"],
  });
  const beforeRetry = await sql.query("select id from journey.jobs");
  expect(await post("photo", meta, "", png)).toEqual({ duplicate: true });
  expect(
    await post("photo-event", {
      correlation: "abc12345",
      stage: "picker_opened",
      count: 1,
      kind: "jpeg",
    }),
  ).toEqual({});
  expect((await sql.query("select id from journey.jobs")).rows.length).toBe(
    beforeRetry.rows.length,
  );
  const update = {
    id,
    photo: photos[0].id,
    version: 0,
    position: 2,
    note: "important",
    favorite: true,
  };
  expect(await post("edit", update, "owner")).toEqual({});
  expect(await post("edit", update, "owner")).toBe(409);
  await post(
    "edit",
    { id, photo: photos[0].id, version: 1, remove: true },
    "owner",
  );
  expect((await post("photos", { id }, "owner")).photos).toEqual([]);
  expect((await post("photos", { id }, "owner")).photo_started_at).toBeTruthy();
  expect(
    (
      await sql.query(
        "select 1 from journey.jobs where kind='delete' and object_key=$1",
        [stored.object_key],
      )
    ).rows,
  ).toHaveLength(1);
  await storage.remove(stored.object_key);
  await expect(storage.get(stored.object_key)).rejects.toThrow();
  await sql.query("update journey.links set expires=now()-interval '1 minute'");
  expect(await post("collection", { token })).toBe(403);
  const next = await post("link", { id }, "owner");
  await post("link", { id, revoke: true }, "owner");
  expect(await post("collection", next)).toBe(403);
  await sql.query(
    "insert into journey.photos(id,project,object_key,filename,bytes,mime,digest,shared,note,position) select gen_random_uuid(),$1,n::text,'a',1,'image/png',n::text,false,'',n from generate_series(1,90)n",
    [id],
  );
  expect(
    await post("photo", { ...meta, id, token: undefined }, "owner", png),
  ).toBe(422);
  const entries = (await post("photos", { id }, "owner")).photos;
  const ordered = [entries[3].id, entries[1].id];
  expect(
    await post(
      "save",
      { id, version: 1, data: { ...data, photoOrder: [randomUUID()] } },
      "owner",
    ),
  ).toBe(409);
  expect(
    (
      await post(
        "save",
        { id, version: 1, data: { ...data, photoOrder: ordered } },
        "owner",
      )
    ).version,
  ).toBe(2);
  expect((await post("projects", {}, "owner"))[0].data.photoOrder).toEqual(
    ordered,
  );
  const finalLink = await post("link", { id }, "owner");
  expect(await post("finish", { id, version: 2 }, "owner")).toEqual({});
  expect(
    (await sql.query("select materials_submitted_at from journey.projects where id=$1", [id]))
      .rows[0].materials_submitted_at,
  ).toBeTruthy();
  expect(
    (
      await sql.query(
        "select kind from journey.jobs where project=$1 and kind in ('submitted','ready') order by kind",
        [id],
      )
    ).rows,
  ).toEqual([{ kind: "ready" }, { kind: "submitted" }]);
  expect(await post("collection", finalLink)).toBe(403);
  expect(await post("link", { id }, "owner")).toBe(409);
  expect(
    await post("photo", { ...meta, token: finalLink.token }, "", png),
  ).toBe(403);
  expect(await post("finish", { id, version: 2 }, "owner")).toBe(409);
  expect(await post("save", { id, version: 1, data }, "owner")).toBe(409);
  await post("inquiries", {
    ...input,
    request: randomUUID(),
    product: "song_only",
  });
  expect(await post("projects", {}, "owner")).toHaveLength(2);
  await post("inquiries", {
    ...input,
    request: randomUUID(),
    product: "premium",
    duration: "long",
  });
  expect(await post("projects", {}, "owner")).toContainEqual(
    expect.objectContaining({
      product: "premium",
      duration: "medium",
      estimate: 1104,
    }),
  );
  expect(await post("projects", {}, "other")).toHaveLength(0);
  const draft = (await post("projects", {}, "owner")).find(
    (p: any) => p.product === "premium",
  );
  expect(draft.limits).toEqual({ min: 30, range: "35–45", max: 50 });
  const premiumShare = await post("link", { id: draft.id }, "owner");
  expect((await post("collection", premiumShare)).remaining).toBe(50);
  await post("save", { id: draft.id, version: 0, data }, "owner");
  const addPhotos = async (start: number, end: number) =>
    sql.query(
      "insert into journey.photos(id,project,object_key,filename,bytes,mime,digest,shared,note,position) select gen_random_uuid(),$1,'premium-'||n::text,'a',1,'image/png',n::text,false,'',n from generate_series($2::int,$3::int)n",
      [draft.id, start, end],
    );
  await addPhotos(1, 29);
  expect(await post("collection", premiumShare)).toEqual({
    valid: true, saved: 29, max: 50, remaining: 21, limits: draft.limits, recipients: ["a"],
  });
  expect(
    await post(
      "finish",
      { id: draft.id, version: 1, allowMissingPhotos: true },
      "owner",
    ),
  ).toBe(409);
  expect(missing(draft, data, 30)).toEqual([]);
  await addPhotos(30, 50);
  expect(await post("collection", premiumShare)).toEqual({
    valid: true, saved: 50, max: 50, remaining: 0, limits: draft.limits, recipients: ["a"],
  });
  expect(
    await post("photo", { ...meta, token: premiumShare.token }, "", png),
  ).toBe(422);
  expect(
    await post(
      "photo",
      { ...meta, token: undefined, id: draft.id },
      "owner",
      png,
    ),
  ).toBe(422);
  expect(await post("delete", { id: draft.id }, "other")).toBe(404);
  expect(await post("delete", { id: draft.id }, "owner")).toEqual({});
  for (const table of ["photos", "details", "jobs", "links"]) {
    expect(
      (
        await sql.query(
          "select 1 from journey." + table + " where project=$1",
          [draft.id],
        )
      ).rows,
    ).toHaveLength(0);
  }
  expect(
    (
      await sql.query(
        "select 1 from journey.jobs where kind='delete' and object_key like 'premium-%'",
      )
    ).rows,
  ).toHaveLength(50);
  expect(await post("delete", { id }, "owner")).toBe(409);
  await post("inquiries", { ...input, request: randomUUID() });
  const incomplete = (await post("projects", {}, "owner"))[0].id;
  const share = await post("link", { id: incomplete }, "owner");
  expect(
    await post(
      "finish",
      { id: incomplete, version: 0, allowMissingPhotos: true },
      "owner",
    ),
  ).toBe(409);
  await post("save", { id: incomplete, version: 0, data }, "owner");
  expect(await post("finish", { id: incomplete, version: 1 }, "owner")).toBe(
    409,
  );
  expect(
    await post(
      "finish",
      { id: incomplete, version: 1, allowMissingPhotos: true },
      "owner",
    ),
  ).toBe(409);
  await sql.query(
    "insert into journey.photos(id,project,object_key,filename,bytes,mime,digest,shared,note,position) select gen_random_uuid(),$1,'medium-'||n::text,'a',1,'image/png',n::text,false,'',n from generate_series(1,50)n",
    [incomplete],
  );
  expect(await post("finish", { id: incomplete, version: 1 }, "owner")).toEqual(
    {},
  );
  expect(await post("collection", share)).toBe(403);
}, 20000);

it("accepts concise answers and only requests relevant lyrics in all 28 combinations", () => {
  for (const occasion of [
    "wedding",
    "anniversary",
    "birthday",
    "bar_mitzvah",
    "bat_mitzvah",
    "just_because",
    "other",
  ]) {
    for (const product of [
      "song_only",
      "premium",
      "video_new_song",
      "video_existing_song",
    ]) {
      const p = {
        id: owner,
        product,
        occasion,
        duration: "medium" as const,
        status: "inquiry",
      };
      const base = {
        creator: "parents",
        people: "א & ב",
        partner1Name: "א",
        partner2Name: "ב",
        personName: "א",
        story: "",
        instructions: "",
        song: "Song",
        genres: [],
        format: "landscape",
        subtitles: "full",
        rights: true,
        date: null,
      };
      if (product === "video_existing_song") {
        expect(missing(p, base, 90)).toEqual([]);
        continue;
      }
      const couple = occasion === "wedding" || occasion === "anniversary";
      const data = {
        ...base,
        voice: "male",
        genres: ["פופ"],
        mood: "mix",
        songLanguage: "he",
        about1: "א",
        story: "ב",
        ...(couple
          ? { about2: "ג", lifeTogether: "ד", howMet: "ה" }
          : { wish: "ו" }),
        ...(["birthday", "bar_mitzvah", "bat_mitzvah"].includes(occasion)
          ? { passions: "ז" }
          : {}),
        ...(["birthday", "just_because", "other"].includes(occasion)
          ? { addressAs: "female" }
          : {}),
        ...(occasion === "birthday" ? { age: "30" } : {}),
        ...(occasion === "anniversary" ? { yearsTogether: "10" } : {}),
        ...(occasion === "other" ? { occasionWhy: "ח" } : {}),
      };
      expect(missing(p, data, 90)).toEqual([]);
      expect(missing(p, { ...data, songLanguage: "other" }, 90)).toContain(
        "songLanguage",
      );
      expect(
        missing(
          p,
          {
            ...data,
            songLanguage: "en",
            sceneIdeas: "Some ideas",
          },
          90,
        ),
      ).toEqual([]);
      if (!couple)
        expect(missing(p, { ...data, wish: " " }, 90)).toEqual(["wish"]);
      if (occasion === "just_because")
        expect(missing(p, { ...data, creator: "friends" }, 90)).toEqual([
          "relation",
        ]);
    }
  }
});

it("keeps pre-release writes off and limits the pilot to the designated address", async () => {
  const previous = env.isProduction;
  try {
    env.isProduction = true;
    vi.stubEnv("JOURNEY_LINK_SECRET", "x".repeat(32));
    vi.stubEnv("JOURNEY_RELEASE", "off");
    expect(await post("inquiries", input)).toBe(503);
    vi.stubEnv("JOURNEY_RELEASE", "pilot");
    vi.stubEnv("JOURNEY_PILOT_EMAIL", input.email);
    expect(await post("login", { email: "other@example.test" })).toBe(403);
    expect(
      await post("inquiries", { ...input, email: "other@example.test" }),
    ).toBe(403);
    expect(await post("projects", {}, "other")).toBe(403);
    expect((await post("inquiries", input)).created).toBe(false);
    const key = 'b'.repeat(64);
    vi.stubEnv('JOURNEY_LOCAL_PILOT', createHash('sha256').update(key).digest('hex')+'|2026-01-01T00:00:00Z');
    const test = {...input, request:randomUUID(),email:'other@example.test'};
    expect(await post('inquiries', test, '', undefined, 'a'.repeat(64))).toBe(403);
    expect((await post('inquiries', test, '', undefined, key)).created).toBe(true);
    expect(await post('projects', {}, '', undefined, key)).toBe(401);
  } finally {
    env.isProduction = previous;
    vi.unstubAllEnvs();
  }
});
it("requires the browser origin and custom header and permits credentialed preflights", async () => {
  const url =
    "http://127.0.0.1:" +
    (server.address() as AddressInfo).port +
    "/api/projects";
  const origin = env.clientOrigins[0];
  for (const headers of [
    { origin },
    { origin: "https://other.example.test", "x-journey": "1" },
    { "x-journey": "1" },
  ]) {
    const res = await fetch(url, {
      method: "POST",
      headers: headers as Record<string, string>,
    });
    expect(res.status).toBe(403);
  }
  const r = await fetch(url, {
    method: "OPTIONS",
    headers: {
      origin,
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type,x-journey,x-photo",
    },
  });
  expect(r.headers.get("access-control-allow-origin")).toBe(origin);
  expect(r.headers.get("access-control-allow-credentials")).toBe("true");
  expect(r.headers.get("access-control-allow-headers")).toContain("x-photo");
});
it("reports an unknown email before sending a sign-in code", async () => {
  expect(await post("login", { email: "nobody@example.test" })).toEqual({ unknown: true });
  expect(await post("login", { email: "nobody@example.test", code: "1234" })).toEqual({ unknown: true });
  await post("inquiries", { ...input, request: randomUUID(), email: "known@example.test" });
  const { currentLoginCode } = await import("./codes");
  const code = await currentLoginCode(client(sql), "known@example.test");
  expect(code).toMatch(/^\d{4}$/);
  expect(await post("login", { email: "Known@example.test", code: "12" })).toBe(400);
  const wrong = code === "0000" ? "0001" : "0000";
  expect(await post("login", { email: "Known@example.test", code: wrong })).toBe(401);
});
