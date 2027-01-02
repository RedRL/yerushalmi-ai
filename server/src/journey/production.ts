import { Router, type Response } from 'express';
import { ZipArchive } from 'archiver';
import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { db } from './db';
import { storage, digest } from './storage';
import { journeyReport } from './report';

export function staffConfig() {
  const {
    STAFF_ACCESS_ISSUER: issuer,
    STAFF_ACCESS_AUD: audience,
    STAFF_ORIGIN: origin,
    STAFF_EMAIL: email,
  } = process.env;
  if (
    !issuer ||
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) ||
    !audience?.trim() ||
    !origin ||
    !/^https:\/\/[a-z0-9.-]+$/.test(origin) ||
    !URL.canParse(origin) ||
    new URL(origin).origin !== origin ||
    !email ||
    !/^[^@\s]+@[^@\s]+$/.test(email)
  )
    return;
  return { issuer, audience, origin, email: email.toLowerCase() };
}
let keys: ReturnType<typeof createRemoteJWKSet> | undefined;
export async function verifyStaff(
  token: string,
  config: NonNullable<ReturnType<typeof staffConfig>>,
  resolver = (keys ??= createRemoteJWKSet(new URL(config.issuer + '/cdn-cgi/access/certs'))),
) {
  const { payload } = await jwtVerify(token, resolver, {
    issuer: config.issuer,
    audience: config.audience,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'email', 'sub'],
  });
  return typeof payload.email === 'string' && payload.email.toLowerCase() === config.email;
}
const cell = (value: unknown) => {
  const s = String(value ?? '').replace(/[\x00-\x1f]/g, ' ');
  return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
};
export const production = Router();
let active = 0;
async function staffAllowed(req: { hostname: string; get(name: string): string | undefined }) {
  const config = staffConfig();
  const token = req.get('Cf-Access-Jwt-Assertion');
  return Boolean(
    config &&
      token &&
      req.hostname === new URL(config.origin).hostname &&
      (await verifyStaff(token, config).catch(() => false)),
  );
}
production.get('/production/journey-report', async (req, res) => {
  res.set({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  if (!(await staffAllowed(req))) {
    res.sendStatus(403);
    return;
  }
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const from = req.query.from
    ? new Date(String(req.query.from))
    : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to) {
    res.sendStatus(400);
    return;
  }
  res.json(await journeyReport(db, from, to));
});
production.get('/production/:id.zip', async (req, res) => {
  res.set({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  const config = staffConfig();
  const token = req.get('Cf-Access-Jwt-Assertion');
  if (
    !config ||
    !token ||
    req.hostname !== new URL(config.origin).hostname ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.params.id) ||
    !(await verifyStaff(token, config).catch(() => false))
  ) {
    res.sendStatus(403);
    return;
  }
  await sendArchive(db, req.params.id, res);
});

export async function sendArchive(database: Pick<typeof db, 'query'>, id: string, res: Response) {
  if (active >= 2) {
    res.set('Retry-After', '15').sendStatus(429);
    return;
  }
  active++;
  const zip = new ZipArchive({ store: true });
  try {
    const {
      rows: [project],
    } = await database.query(
      `select p.reference,p.name,p.phone,p.email,p.language,p.experience,p.product,p.occasion,
 to_char(p.event_date,'YYYY-MM-DD') as needed_by,p.description,p.coupon,p.estimate,p.confirmed,p.currency,p.payment,p.status,d.data
 from journey.projects p join journey.details d on p.id=d.project
 where p.id=$1 and p.status in ('ready','production','delivered')`,
      [id],
    );
    if (!project) {
      res.sendStatus(404);
      return;
    }
    const { data, ...info } = project;
    const { rows } = await database.query(
      `select id,filename,mime,shared,contributor,note,object_key,digest from journey.photos
 where project=$1 order by position,created_at,id`,
      [id],
    );
    const present = new Set(rows.map((ph) => ph.id));
    const chosen = [...new Set<string>(data.photoOrder ?? [])].filter((photo) => present.has(photo));
    const order = new Map<string, number>(chosen.map((photo, i) => [photo, i + 1]));
    rows.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
    const pad = (n: number) => String(n).padStart(3, '0');
    let unordered = 0;
    res.attachment('Project-' + project.reference + '.zip');
    const disconnected = new AbortController();
    res.once('close', () => disconnected.abort());
    const done = pipeline(zip, res);
    void done.catch(() => {}); // client disconnects also destroy the archive
    zip.on('warning', (e) => zip.destroy(e));
    const add = async (name: string, bytes: Buffer | string) => {
      if (res.destroyed || zip.destroyed) throw Error();
      const entry = once(zip, 'entry', {
        signal: AbortSignal.any([disconnected.signal, AbortSignal.timeout(120000)]),
      });
      zip.append(bytes, { name });
      await entry;
    };
    await add('Project-Details.txt', JSON.stringify(info, null, 2));
    await add('Questionnaire.txt', JSON.stringify(data, null, 2));
    const csv = [
      ['file', 'selected order (blank = free)', 'original', 'uploaded by', 'note', 'photo id'],
    ];
    for (const ph of rows) {
      if (res.destroyed) throw Error();
      const ext = (
        { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>
      )[ph.mime];
      if (!ext || ph.object_key !== 'journey/' + id + '/' + ph.id) throw Error();
      const position = order.get(ph.id);
      const name = position
        ? 'Order-' + pad(position) + '-of-' + pad(chosen.length)
        : 'Unordered-' + pad(++unordered);
      const file = 'Photos/' + name + '.' + ext;
      const bytes = await storage.get(ph.object_key);
      if (digest(bytes) !== ph.digest) throw Error();
      await add(file, bytes);
      csv.push([
        file,
        String(order.get(ph.id) ?? ''),
        ph.filename,
        ph.shared ? ph.contributor : info.name,
        ph.note,
        ph.id,
      ]);
    }
    await add('Photo-Order.csv', '\uFEFF' + csv.map((row) => row.map(cell).join(',')).join('\r\n'));
    await zip.finalize();
    await done;
  } catch {
    console.error('Production archive interrupted');
    if (res.headersSent) res.destroy();
    else if (!res.destroyed) {
      res.removeHeader('Content-Disposition');
      res.sendStatus(503);
    }
  } finally {
    zip.destroy();
    active--;
  }
}
