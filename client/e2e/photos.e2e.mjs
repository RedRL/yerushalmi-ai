import { chromium, webkit } from 'playwright';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sharp = require('../../server/node_modules/sharp');
const root = dirname(fileURLToPath(import.meta.url));
const fixtures = join(root, 'fixtures');
const origin = 'http://localhost:4223';
const api = 'http://localhost:44223/api';
let email = 'e2e-photos@example.test';

async function ensureFixtures() {
  mkdirSync(fixtures, { recursive: true });
  if (!existsSync(join(fixtures, 'sample.heic'))) {
    const response = await fetch('https://loremfile.dev/heic/640x480.heic');
    if (!response.ok) throw new Error('Could not download HEIC fixture');
    writeFileSync(join(fixtures, 'sample.heic'), Buffer.from(await response.arrayBuffer()));
  }
  if (!existsSync(join(fixtures, 'sample.heif'))) {
    writeFileSync(join(fixtures, 'sample.heif'), readFileSync(join(fixtures, 'sample.heic')));
  }
  const write = async (name, pipeline) => {
    const path = join(fixtures, name);
    if (!existsSync(path)) await pipeline.toFile(path);
    return path;
  };
  return {
    jpeg: await write('one.jpg', sharp({ create: { width: 64, height: 48, channels: 3, background: '#c45c26' } }).jpeg({ quality: 90 })),
    png: await write('shot.png', sharp({ create: { width: 80, height: 60, channels: 3, background: '#265c9c' } }).png()),
    webp: await write('pic.webp', sharp({ create: { width: 72, height: 54, channels: 3, background: '#2e8b57' } }).webp()),
    large: await write('large.jpg', sharp({ create: { width: 2400, height: 1800, channels: 3, background: '#8844aa' } }).jpeg({ quality: 90 })),
    twinA: await write('IMG_0001.jpg', sharp({ create: { width: 50, height: 40, channels: 3, background: '#aa4444' } }).jpeg()),
    twinB: await write('twin-b.jpg', sharp({ create: { width: 50, height: 40, channels: 3, background: '#44aa44' } }).jpeg()),
    heic: join(fixtures, 'sample.heic'),
    heif: join(fixtures, 'sample.heif'),
    nameless: await write('nameless.jpg', sharp({ create: { width: 36, height: 36, channels: 3, background: '#333333' } }).jpeg()),
    guest: await write('guest-ui.png', sharp({ create: { width: 44, height: 44, channels: 3, background: '#1188aa' } }).png()),
  };
}

async function apiPost(path, body, cookie = '', bytes) {
  const headers = { origin, 'x-journey': '1' };
  if (cookie) headers.cookie = cookie;
  if (bytes) {
    headers['content-type'] = 'application/octet-stream';
    headers['x-photo'] = Buffer.from(JSON.stringify(body)).toString('base64');
  } else headers['content-type'] = 'application/json';
  const response = await fetch(api + '/' + path, {
    method: 'POST',
    headers,
    body: bytes ?? JSON.stringify(body),
  });
  const setCookie = response.headers.get('set-cookie') || '';
  const json = response.headers.get('content-type')?.includes('json') ? await response.json() : null;
  return { status: response.status, json, cookie: setCookie.split(';')[0] || cookie };
}

async function createProject() {
  email = 'e2e-photos-' + crypto.randomUUID().slice(0, 8) + '@example.test';
  const request = crypto.randomUUID();
  const inquiry = await apiPost('inquiries', {
    request,
    name: 'E2E Photos',
    phone: '0500000000',
    email,
    consent: true,
    language: 'he',
    experience: 'clips',
    product: 'video_new_song',
    occasion: 'יום הולדת',
    date: null,
    duration: 'short',
    description: '',
    coupon: '',
  });
  if (inquiry.status !== 200) throw new Error('inquiry failed ' + inquiry.status);
  const start = await apiPost('login', { email });
  if (start.status !== 200 || !start.json?.demoCode) throw new Error('login start failed ' + start.status);
  const login = await apiPost('login', { email, code: start.json.demoCode });
  if (login.status !== 200) throw new Error('login failed ' + login.status);
  const projects = await apiPost('projects', {}, login.cookie);
  return { cookie: login.cookie, project: projects.json[0], code: start.json.demoCode };
}

async function authorize(page, cookie) {
  const value = cookie.split('=').slice(1).join('=');
  await page.context().addCookies([
    { name: 'demoSession', value, domain: 'localhost', path: '/api', httpOnly: true, sameSite: 'Strict' },
  ]);
}

async function dismissCookies(page) {
  const accept = page.getByRole('button', { name: /אישור הכל|Accept all/ });
  if (await accept.count()) await accept.first().click().catch(() => undefined);
}

async function openProject(page, cookie, code) {
  await authorize(page, cookie);
  await page.goto(origin + '/clips/projects');
  await dismissCookies(page);
  await Promise.race([
    page.locator('app-photos').waitFor({ timeout: 15000 }),
    page.locator('button.row').first().waitFor({ timeout: 15000 }),
    page.locator('input[name=email], input[type=email][autocomplete=email]').first().waitFor({ timeout: 15000 }),
  ]).catch(() => undefined);
  if (await page.locator('app-photos').count()) return;
  if (await page.locator('button.row').count()) {
    await page.locator('button.row').first().click();
    await page.locator('app-photos').waitFor({ timeout: 15000 });
    return;
  }
  await page.locator('input[type=email]').locator('visible=true').fill(email);
  await page.getByRole('button', { name: /שלחו לי קוד חדש|Send a new code/ }).click();
  const shown = page.locator('strong[dir=ltr]');
  await shown.first().waitFor({ timeout: 10000 });
  code = (await shown.first().textContent())?.trim() || code;
  await page.locator('input[autocomplete=one-time-code]').fill(code);
  await page.getByRole('button', { name: /כניסה|Sign in/ }).click();
  await page.locator('button.row').first().click({ timeout: 15000 });
  await page.locator('app-photos').waitFor({ timeout: 15000 });
}

async function grantRights(page) {
  const rights = page.locator('app-photos label.consent-checkbox input[type=checkbox]').first();
  await rights.waitFor({ timeout: 10000 });
  if (!(await rights.isChecked())) await rights.check();
}

async function dismissDuplicate(page) {
  const skip = page.locator('dialog.project-dialog[open]').getByRole('button', { name: /דילוג|Skip/ });
  while (await skip.count()) {
    await skip.first().click();
    await page.waitForTimeout(200);
  }
}

async function waitForTiles(page, count) {
  await page.waitForFunction(
    (expected) => document.querySelectorAll('.file-upload__tile').length >= expected,
    count,
    { timeout: 20000 },
  );
}

async function runEngine(name, launcher, files) {
  const browser = await launcher.launch();
  const results = [];
  const viewports = [
    { width: 1280, height: 800 },
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 393, height: 852 },
    { width: 430, height: 932 },
  ];
  try {
    const { project, cookie, code } = await createProject();
    for (const viewport of viewports) {
      const page = await browser.newPage({ viewport });
      await openProject(page, cookie, code);
      const save = await page.locator('button.upload-action').count();
      if (save) throw new Error(name + ' still shows Save photos');
      await page.locator('input[type=file]').waitFor();
      const box = await page.locator('.file-upload__dropzone').boundingBox();
      if (!box || box.width < 120) throw new Error(name + ' dropzone too small at ' + viewport.width);
      results.push({ engine: name, viewport: viewport.width, picker: true, saveGone: true });
      await page.close();
    }

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await openProject(page, cookie, code);
    await page.locator('input[type=file]').click({ trial: true }).catch(() => undefined);
    const blocked = page.locator('input[type=file]');
    await blocked.evaluate((input) => input.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    await grantRights(page);
    await page.locator('input[type=file]').setInputFiles(files.jpeg);
    await waitForTiles(page, 1);
    results.push({ engine: name, check: 'jpeg-preview', ok: true });
    await page.waitForTimeout(2500);
    await page.reload();
    await openProject(page, cookie, code);
    await waitForTiles(page, 1);
    results.push({ engine: name, check: 'refresh-persist', ok: true });

    await grantRights(page);
    await page.locator('input[type=file]').setInputFiles(files.heic);
    await page.waitForTimeout(2500);
    results.push({ engine: name, check: 'heic-select', tiles: await page.locator('.file-upload__tile').count() });
    await page.locator('input[type=file]').setInputFiles(files.heif);
    await page.waitForTimeout(2500);
    results.push({ engine: name, check: 'heif-select', tiles: await page.locator('.file-upload__tile').count() });
    await page.locator('input[type=file]').setInputFiles([files.png, files.webp, files.large]);
    await page.waitForTimeout(4000);
    results.push({ engine: name, check: 'multi-select', tiles: await page.locator('.file-upload__tile').count() });

    await page.locator('input[type=file]').setInputFiles(files.jpeg);
    await page.waitForTimeout(800);
    const duplicate = page.locator('dialog.project-dialog[open]');
    results.push({ engine: name, check: 'repeat-same-file', dialog: await duplicate.count() });
    await dismissDuplicate(page);

    const twinCopy = join(fixtures, 'IMG_0001-copy.jpg');
    writeFileSync(twinCopy, readFileSync(files.twinB));
    await page.locator('input[type=file]').setInputFiles([
      { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: readFileSync(files.twinA) },
      { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: readFileSync(twinCopy) },
    ]);
    await page.waitForTimeout(1000);
    results.push({ engine: name, check: 'identical-names', tiles: await page.locator('.file-upload__tile').count() });
    await dismissDuplicate(page);

    await page.evaluate(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    results.push({ engine: name, check: 'focus-visibility', tiles: await page.locator('.file-upload__tile').count() });

    const photos = await apiPost('photos', { id: project.id }, cookie);
    results.push({ engine: name, check: 'server-photos', count: Array.isArray(photos.json) ? photos.json.length : photos.status });
    if (!Array.isArray(photos.json) || photos.json.length < 1) throw new Error(name + ' photos were not persisted');

    await dismissDuplicate(page);
    const remove = page.locator('.file-upload__remove').first();
    if (await remove.count()) {
      await remove.click();
      const undo = page.getByRole('button', { name: /ביטול|Undo/ });
      if (await undo.count()) await undo.click();
      results.push({ engine: name, check: 'undo-remove', ok: true });
    }

    const link = await apiPost('link', { id: project.id }, cookie);
    const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await guest.goto(origin + '/collect#' + link.json.token);
    await dismissCookies(guest);
    await guest.locator('app-photos').waitFor({ timeout: 15000 });
    await guest.locator('input[autocomplete=name], input.field__control').first().fill('Guest E2E');
    const guestRights = guest.locator('label.consent-checkbox input[type=checkbox]').first();
    await guestRights.check();
    await guest.locator('input[type=file]').setInputFiles(files.guest);
    await waitForTiles(guest, 1);
    await guest.waitForTimeout(2500);
    const afterGuest = await apiPost('photos', { id: project.id }, cookie);
    if (!Array.isArray(afterGuest.json) || afterGuest.json.length <= photos.json.length)
      throw new Error(name + ' guest photo was not persisted');
    results.push({
      engine: name,
      check: 'guest-ui-upload',
      count: afterGuest.json.length,
    });
    await guest.close();
    await page.close();
  } finally {
    await browser.close();
  }
  return results;
}

const files = await ensureFixtures();
if (!readFileSync(files.heic).subarray(4, 12).toString('ascii').includes('ftyp')) throw new Error('HEIC fixture is not a real image');
const health = await fetch('http://localhost:44223/api/health').catch(() => null);
if (!health?.ok) throw new Error('E2E demo API is not running on 44223');

const report = [];
report.push(...(await runEngine('chromium', chromium, files)));
report.push(...(await runEngine('webkit', webkit, files)));

const owner = await createProject();
const jpeg = readFileSync(files.jpeg);
const uploaded = await apiPost(
  'photo',
  { id: owner.project.id, filename: 'persist.jpg', note: '', contributor: '', rights: true },
  owner.cookie,
  jpeg,
);
const listed = await apiPost('photos', { id: owner.project.id }, owner.cookie);
if (uploaded.status !== 200 || !listed.json?.length) throw new Error('HTTP persistence failed');
const listedAgain = await apiPost('photos', { id: owner.project.id }, owner.cookie);
if (!listedAgain.json?.length) throw new Error('Fresh project fetch lost the photo');
const link = await apiPost('link', { id: owner.project.id }, owner.cookie);
const guest = await apiPost(
  'photo',
  { token: link.json.token, filename: 'guest.jpg', note: '', contributor: 'Guest', rights: true },
  '',
  readFileSync(files.png),
);
const afterGuest = await apiPost('photos', { id: owner.project.id }, owner.cookie);
if (guest.status !== 200 || afterGuest.json.length < 2) throw new Error('Guest HTTP upload failed');
const removed = await apiPost(
  'edit',
  { id: owner.project.id, photo: listed.json[0].id, version: listed.json[0].version, remove: true, position: 1, note: '', favorite: false },
  owner.cookie,
);
if (removed.status !== 200) throw new Error('Photo removal failed');

writeFileSync(join(root, 'last-report.json'), JSON.stringify({ report, persist: listed.json.length, guest: afterGuest.json.length }, null, 2));
console.log(JSON.stringify({ report, persist: listed.json.length, guest: afterGuest.json.length }, null, 2));
