import express, { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import { localPilot } from './pilot';
import { z } from 'zod';
import { env } from '../config/env';
import { inquiriesRateLimiter, uploadsRateLimiter } from '../middleware/rate-limit';
import { db, transaction } from './db';
import { Failure, user, login, logout } from './auth';
import { issueLoginCode } from './codes';
import { details, email, lead, limits, missing, quote, recipients, Project } from './model';
import { decode, digest, storage } from './storage';
import { drain } from './jobs';

const linkKey = process.env.JOURNEY_LINK_SECRET || (!env.isProduction ? randomBytes(32) : null);
function linkToken(id: string, nonce: string) {
  if (!linkKey) throw new Failure(503);
  return createHmac('sha256', linkKey)
    .update(id + ':' + nonce)
    .digest('hex');
}
const services = { db, transaction, user, login, logout, drain };

// Stored photos never change, so their previews can be reused.
const previews = new Map<string, Promise<Buffer>>();
function previewOf(key: string, source?: Buffer) {
  let preview = previews.get(key);
  if (preview) {
    previews.delete(key);
  } else {
    preview = (async () => {
      const bytes = source ?? (await storage.get(key));
      const sharp = (await import('sharp')).default;
      return sharp(bytes, { sequentialRead: true })
        .resize(480, 480, { fit: 'inside', withoutEnlargement: true, fastShrinkOnLoad: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 72 })
        .toBuffer();
    })();
    preview.catch(() => previews.delete(key));
  }
  previews.set(key, preview);
  while (previews.size > 600) previews.delete(previews.keys().next().value!);
  return preview;
}
export function createJourney({ db, transaction, user, login, logout, drain } = services) {
  const journey = express.Router();
  const pilot = () => env.isProduction && process.env.JOURNEY_RELEASE === 'pilot';
  const allowed = (req: Request, email?: string) =>
    !pilot() || (!!email && email === process.env.JOURNEY_PILOT_EMAIL?.trim().toLowerCase()) ||
    localPilot()?.accepts(req.get('x-local-pilot'));
  journey.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!env.clientOrigins.includes(req.get('origin') || '') || req.get('x-journey') !== '1') {
      res.sendStatus(403);
      return;
    }
    if (env.isProduction && !pilot() && process.env.JOURNEY_RELEASE !== 'public') {
      res.sendStatus(503);
      return;
    }
    if (
      pilot() &&
      ['/login', '/inquiries'].includes(req.path.toLowerCase().replace(/\/+$/, '')) &&
      (typeof req.body?.email !== 'string' || !allowed(req, req.body.email.trim().toLowerCase()))
    ) {
      res.sendStatus(403);
      return;
    }
    next();
  });
  function route(fn: (req: Request, res: Response) => Promise<unknown>) {
    return async (req: Request, res: Response) => {
      try {
        const result = await fn(req, res);
        if (!res.headersSent) res.json(result ?? {});
      } catch (e) {
        res.sendStatus(e instanceof Failure ? e.status : e instanceof z.ZodError ? 400 : 503);
      }
    };
  }
  journey.post(
    '/inquiries',
    inquiriesRateLimiter,
    route(async (req) => {
      const x = lead.parse(req.body),
        price = quote(x);
      const result = await transaction(async (c) => {
        const values = [
          x.request,
          x.email,
          x.name,
          x.phone,
          x.language,
          x.experience,
          x.product,
          x.experience === 'weddings' ? 'wedding' : x.occasion,
          x.date,
          'medium', // Standard photo allowance for new projects.
          x.description,
          x.attribution,
          price.couponCode,
          price.total,
        ];
        let p: { id: string; reference: number } | undefined;
        let duplicate = false;
        for (let attempt = 0; attempt < 40 && !p && !duplicate; attempt++) {
          const reference = randomInt(10000, 100000);
          const taken = await c.query('select 1 from journey.projects where reference=$1', [reference]);
          if (taken.rows.length) continue;
          await c.query('savepoint inquiry_reference');
          try {
            p = (
              await c.query(
                `insert into journey.projects(reference,request_id,email,name,phone,language,experience,product,occasion,event_date,duration,description,attribution,coupon,estimate)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) on conflict(request_id) do nothing returning *`,
                [reference, ...values],
              )
            ).rows[0];
            await c.query('release savepoint inquiry_reference');
            if (!p) duplicate = true;
          } catch (error) {
            await c.query('rollback to savepoint inquiry_reference');
            if ((error as { code?: string }).code !== '23505') throw error;
          }
        }
        if (!p) {
          const old = (
            await c.query('select * from journey.projects where request_id=$1 and email=$2', [
              x.request,
              x.email,
            ])
          ).rows[0];
          if (!old) throw new Failure(duplicate ? 409 : 503);
          return {
            reference: old.reference,
            total: old.estimate,
            limits: limits(old),
            created: false,
          };
        }
        await c.query('insert into journey.details(project) values($1)', [p.id]);
        await issueLoginCode(c, x.email, { force: true });
        await c.query(
          "insert into journey.jobs(project,kind) values($1,'business'),($1,'customer')",
          [p.id],
        );
        return {
          reference: p.reference,
          total: price.total,
          limits: limits({ id: p.id, product: x.product, duration: 'medium', status: 'inquiry' }),
          created: true,
        };
      });
      void drain();
      return result;
    }),
  );
  journey.post(
    '/login',
    rateLimit({
      windowMs: 900000,
      limit: 80,
      skip: () => env.nodeEnv !== 'production',
    }),
    route(async (req, res) => {
      const address = email.parse(req.body?.email);
      const known = await db.query(
        `select 1 from journey.projects where email=$1
 union all select 1 from journey.profiles u join journey.projects p on p.owner=u.id where u.email=$1 limit 1`,
        [address],
      );
      if (!known.rows.length) return { unknown: true };
      return login(req, res);
    }),
  );
  journey.post('/logout', route(logout));
  journey.post(
    '/projects',
    route(async (req) => {
      const u = await user(req);
      if (!allowed(req, u.email)) throw new Failure(403);
      return transaction(async (c) => {
        await c.query(
          'insert into journey.profiles(id,email,language) values($1,$2,$3) on conflict(id) do update set email=excluded.email,updated_at=now()',
          [u.id, u.email, req.body.language === 'en' ? 'en' : 'he'],
        );
        await c.query('update journey.projects set owner=$1 where email=$2 and owner is null', [
          u.id,
          u.email,
        ]);
        const { rows } = await c.query(
          `select p.id,p.reference,p.experience,p.product,p.occasion,to_char(p.event_date,'YYYY-MM-DD') as date,p.duration,p.description,p.estimate,p.confirmed,p.payment,p.status,
 p.photo_started_at,p.photo_completed_at,p.photo_legacy,p.materials_submitted_at,
 d.data,d.version,d.updated_at, l.expires,l.nonce,
 (select count(*)::int from journey.photos where project=p.id) as count
 from journey.projects p join journey.details d on d.project=p.id left join journey.links l on l.project=p.id and not l.revoked and l.expires>now()
 where p.owner=$1 order by p.created_at desc`,
          [u.id],
        );
        return rows.map(({ nonce, ...p }) => ({
          ...p,
          token: nonce ? linkToken(p.id, nonce) : undefined,
          limits: limits(p),
          missing: missing(p, p.data, p.count),
        }));
      });
    }),
  );
  async function owned(
    req: Request,
    fn: (c: PoolClient, p: Project) => Promise<unknown>,
    write = true,
  ) {
    const u = await user(req),
      id = z.string().uuid().parse(req.body.id);
    if (!allowed(req, u.email)) throw new Failure(403);
    return transaction(async (c) => {
      const p = (
        await c.query('select * from journey.projects where id=$1 and owner=$2 for update', [
          id,
          u.id,
        ])
      ).rows[0];
      if (!p) throw new Failure(404);
      if (write && p.status !== 'inquiry') throw new Failure(409);
      return fn(c, p);
    });
  }
  journey.post(
    '/delete',
    route(async (req) => {
      await owned(req, async (c, p) => {
        if (
          (await c.query("select 1 from journey.projects where id=$1 and payment='unpaid'", [p.id]))
            .rowCount !== 1
        )
          throw new Failure(409);
        await c.query(
          "with gone as (delete from journey.photos where project=$1 returning object_key) insert into journey.jobs(kind,object_key) select 'delete',object_key from gone",
          [p.id],
        );
        for (const table of ['jobs', 'links', 'details'])
          await c.query('delete from journey.' + table + ' where project=$1', [p.id]);
        await c.query('delete from journey.projects where id=$1', [p.id]);
      });
      void drain();
    }),
  );
  journey.post(
    '/save',
    route((req) =>
      owned(req, async (c, p) => {
        const data = details.parse(req.body.data);
        if (
          data.photoOrder?.length &&
          (
            await c.query('select id from journey.photos where project=$1 and id=any($2::uuid[])', [
              p.id,
              data.photoOrder,
            ])
          ).rowCount !== data.photoOrder.length
        )
          throw new Failure(409);
        const r = await c.query(
          'update journey.details set data=$1,version=version+1,updated_at=now() where project=$2 and version=$3 returning version,updated_at',
          [data, p.id, z.number().int().parse(req.body.version)],
        );
        if (!r.rowCount) throw new Failure(409);
        await c.query('update journey.projects set event_date=$2,updated_at=now() where id=$1', [
          p.id,
          data.date,
        ]);
        return r.rows[0];
      }),
    ),
  );
  journey.post(
    '/finish',
    route(async (req) => {
      await owned(req, async (c, p) => {
        const d = (await c.query('select * from journey.details where project=$1', [p.id])).rows[0];
        const count = await photoCount(c, p.id);
        if (d.version !== req.body.version || missing(p, d.data, count).length)
          throw new Failure(409);
        await c.query(
          "update journey.projects set status='ready',materials_submitted_at=coalesce(materials_submitted_at,now()),updated_at=now() where id=$1",
          [p.id],
        );
        await c.query('update journey.links set revoked=true where project=$1', [p.id]);
        await c.query(
          "insert into journey.jobs(project,kind) values($1,'ready'),($1,'submitted')",
          [p.id],
        );
      });
      void drain();
    }),
  );
  journey.post(
    '/link',
    route((req) =>
      owned(req, async (c, p) => {
        if (!limits(p)) throw new Failure(400);
        if (req.body.revoke === true) {
          await c.query('update journey.links set revoked=true where project=$1', [p.id]);
          return;
        }
        const nonce = randomUUID(),
          token = linkToken(p.id, nonce);
        const { rows } = await c.query(
          `insert into journey.links(project,digest,nonce,expires) values($1,$2,$3,now()+interval '14 days')
 on conflict(project) do update set nonce=excluded.nonce,digest=excluded.digest,expires=excluded.expires,revoked=false,created_at=now() returning expires`,
          [p.id, digest(token), nonce],
        );
        return { token, expires: rows[0].expires };
      }),
    ),
  );
  async function notePhotoMilestones(c: PoolClient, p: Project) {
    const count = await photoCount(c, p.id);
    const min = limits(p)?.min ?? null;
    await c.query(
      `update journey.projects set
        photo_started_at = coalesce(photo_started_at, case when $2 > 0 then now() end),
        photo_completed_at = coalesce(photo_completed_at, case when $3::int is not null and $2 >= $3 then now() end)
       where id=$1`,
      [p.id, count, min],
    );
  }
  async function photoCount(c: PoolClient, id: string) {
    return (await c.query('select count(*)::int n from journey.photos where project=$1', [id]))
      .rows[0].n;
  }
  async function uploadAccess(
    req: Request,
    fn: (c: PoolClient, p: Project) => Promise<unknown>,
    checkLimit = true,
  ) {
    const check = async (c: PoolClient, p: Project) => {
      const q = limits(p);
      if (!allowed(req, p.email) || !q || p.status !== 'inquiry') throw new Failure(403);
      if (checkLimit && (await photoCount(c, p.id)) >= q.max) throw new Failure(422);
      return fn(c, p);
    };
    if (!req.body.token) return owned(req, check);
    const hash = digest(
      z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .parse(req.body.token),
    );
    return transaction(async (c) => {
      const p = (
        await c.query(
          `select p.* from journey.projects p where p.id=(select project from journey.links where digest=$1) for update`,
          [hash],
        )
      ).rows[0];
      if (
        !p ||
        !(
          await c.query(
            'select 1 from journey.links where project=$1 and digest=$2 and not revoked and expires>clock_timestamp()',
            [p.id, hash],
          )
        ).rowCount
      )
        throw new Failure(403);
      return check(c, p);
    });
  }
  journey.post(
    '/collection',
    uploadsRateLimiter,
    route((req) =>
      uploadAccess(req, async (c, p) => {
        const saved = await photoCount(c, p.id);
        const quota = limits(p)!;
        const max = quota.max;
        const names = (
          await c.query(
            `select data->>'people' as people, data->>'personName' as "personName",
 data->>'partner1Name' as "partner1Name", data->>'partner2Name' as "partner2Name"
 from journey.details where project=$1`,
            [p.id],
          )
        ).rows[0];
        return {
          valid: true,
          saved,
          max,
          limits: quota,
          recipients: recipients(p, names),
          remaining: Math.max(0, max - saved),
        };
      }, false),
    ),
  );
  let processing = 0;
  journey.post(
    '/photo',
    uploadsRateLimiter,
    (req, res, next) => {
      if (!req.is('application/octet-stream')) {
        res.sendStatus(415);
        return;
      }
      if (processing >= 3) {
        res.set('Retry-After', '2').sendStatus(429);
        return;
      }
      processing++;
      res.once('close', () => {
        processing--;
      });
      next();
    },
    express.raw({ type: 'application/octet-stream', limit: '15mb' }),
    route(async (req) => {
      const raw = req.body;
      if (!Buffer.isBuffer(raw) || !raw.length) throw new Failure(400);
      let metadata: unknown;
      try {
        metadata = JSON.parse(Buffer.from(req.get('x-photo') || '', 'base64').toString());
      } catch {
        throw new Failure(400);
      }
      req.body = z
        .object({
          id: z.string().uuid().optional(),
          token: z.string().optional(),
          filename: z.string().max(255),
          note: z.string().max(300),
          contributor: z.string().trim().max(80),
          rights: z.literal(true),
        })
        .parse(metadata);
      if (req.body.token && !req.body.contributor) throw new Failure(400);
      const project = await uploadAccess(req, async (_, p) => p.id, false);

      const image = await decode(raw).catch(() => {
        throw new Failure(415);
      });
      const hash = digest(image.bytes);
      const duplicate = await uploadAccess(
        req,
        async (c, p) => {
          if (p.id !== project) throw new Failure(403);
          if (
            (
              await c.query('select 1 from journey.photos where project=$1 and digest=$2', [
                p.id,
                hash,
              ])
            ).rowCount
          )
            return true;
          if ((await photoCount(c, p.id)) >= limits(p)!.max) throw new Failure(422);
          return false;
        },
        false,
      );
      if (duplicate) return { duplicate: true };
      const id = randomUUID(),
        key = 'journey/' + project + '/' + id;
      const job = (
        await db.query(
          "insert into journey.jobs(kind,object_key,due) values('delete',$1,now()+interval '1 hour') returning id",
          [key],
        )
      ).rows[0];
      await storage.put(key, image.bytes, image.mime);
      await uploadAccess(req, async (c, p) => {
        if (p.id !== project) throw new Failure(403);
        const r = await c.query(
          `insert into journey.photos(id,project,object_key,filename,bytes,mime,digest,contributor,shared,note,position)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict(project,digest) do nothing`,
          [
            id,
            p.id,
            key,
            req.body.filename,
            image.bytes.length,
            image.mime,
            hash,
            req.body.contributor,
            !!req.body.token,
            req.body.note,
            (await photoCount(c, p.id)) + 1,
          ],
        );
        if (r.rowCount) {
          const removed = await c.query('delete from journey.jobs where id=$1 and attempts=0', [
            job.id,
          ]);
          if (!removed.rowCount) throw new Failure(409);
          await notePhotoMilestones(c, p);
        }
      });
      void previewOf(key, image.bytes).catch(() => undefined);
      void drain();
      return { id };
    }),
  );
  journey.post(
    '/photo-event',
    uploadsRateLimiter,
    route(async (req) => {
      const event = z
        .object({
          correlation: z.string().regex(/^[a-z0-9]{4,16}$/i),
          stage: z.enum([
            'picker_opened',
            'selection_received',
            'selection_empty',
            'read_started',
            'read_succeeded',
            'read_failed',
            'preview_succeeded',
            'preview_failed',
            'compress_succeeded',
            'compress_failed',
            'upload_started',
            'upload_succeeded',
            'upload_failed',
            'persist_confirmed',
            'picker_returned_without_selection',
          ]),
          count: z.number().int().min(0).max(200).optional(),
          category: z.enum(['timeout', 'unreadable', 'empty', 'network', 'auth', 'limit', 'invalid', 'quota', 'preview', 'compress', 'cancelled', 'unknown']).optional(),
          kind: z.enum(['heic', 'heif', 'png', 'webp', 'jpeg', 'missing-mime', 'other']).optional(),
        })
        .parse(req.body);
      console.info('Photo diagnostic', event);
      return {};
    }),
  );
  journey.post(
    '/photos',
    route((req) =>
      owned(
        req,
        async (c, p) => {
          const photos = (
            await c.query(
              'select id,version,filename,note,contributor,shared,favorite,position from journey.photos where project=$1 order by position,created_at',
              [p.id],
            )
          ).rows;
          const milestones = (
            await c.query(
              'select photo_started_at,photo_completed_at,photo_legacy,materials_submitted_at from journey.projects where id=$1',
              [p.id],
            )
          ).rows[0];
          return { photos, ...milestones };
        },
        false,
      ),
    ),
  );
  journey.post(
    '/preview',
    route(async (req, res) => {
      const image = (await owned(
        req,
        async (c, p) => {
          const r = await c.query(
            'select object_key,mime from journey.photos where project=$1 and id=$2',
            [p.id, z.string().uuid().parse(req.body.photo)],
          );
          if (!r.rowCount) throw new Failure(404);
          return r.rows[0];
        },
        false,
      )) as { object_key: string; mime: string };
      res.type('image/jpeg').send(await previewOf(image.object_key));
    }),
  );
  journey.post(
    '/previews',
    route(async (req) => {
      const ids = z.array(z.string().uuid()).min(1).max(12).parse(req.body.photos);
      const images = (await owned(
        req,
        async (c, p) =>
          (
            await c.query('select id,object_key from journey.photos where project=$1 and id=any($2::uuid[])', [
              p.id,
              ids,
            ])
          ).rows,
        false,
      )) as { id: string; object_key: string }[];
      const result: Record<string, string> = {};
      const queue = [...images];
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let image = queue.shift(); image; image = queue.shift()) {
            try {
              result[image.id] = (await previewOf(image.object_key)).toString('base64');
            } catch {
              /* The client retries missing previews. */
            }
          }
        }),
      );
      return result;
    }),
  );
  journey.post(
    '/edit',
    route(async (req) => {
      const result = await owned(req, async (c, p) => {
        const id = z.string().uuid().parse(req.body.photo);
        const version = z.number().int().nonnegative().parse(req.body.version);
        if (
          !(
            await c.query(
              'select 1 from journey.photos where project=$1 and id=$2 and version=$3',
              [p.id, id, version],
            )
          ).rowCount
        )
          throw new Failure(409);
        if (req.body.remove === true) {
          await c.query(
            `with gone as (delete from journey.photos where project=$1 and id=$2 returning object_key)
 insert into journey.jobs(kind,object_key) select 'delete',object_key from gone`,
            [p.id, id],
          );
          return;
        }
        const { note, position, favorite } = z
          .object({
            note: z.string().max(300),
            position: z.number().int().min(1).max(120),
            favorite: z.boolean(),
          })
          .parse(req.body);
        await c.query(
          'update journey.photos set version=version+1,note=$3,position=$4,favorite=$5 where project=$1 and id=$2',
          [p.id, id, note, position, favorite],
        );
      });
      void drain();
      return result;
    }),
  );
  return journey;
}
export const journey = createJourney();
