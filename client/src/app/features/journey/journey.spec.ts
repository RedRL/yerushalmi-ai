import { RouterTestingHarness } from '@angular/router/testing';
import { Photos, retryUpload } from './photos';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, expect, it, vi } from 'vitest';
import { ConfiguratorComponent } from './inquiry';
import { PackageChoice } from './common';
import { environment } from '../../../environments/environment';
import { Area, Project } from './area';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { sanitizeParams, sanitizeTrackedUrl } from '../../core/analytics/analytics-sanitize';
import { CONFIGURATOR_EXPERIENCE_MODE } from '../configurator/experience/experience-mode';

const track = vi.fn();
function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      PackageChoice,
      { provide: AnalyticsService, useValue: { track, leadRecord: () => undefined } },
      { provide: CONFIGURATOR_EXPERIENCE_MODE, useValue: 'weddings' },
    ],
  });
}
afterEach(() => {
  localStorage.removeItem('yerushalmi.inquiry.v1');
  localStorage.removeItem('yerushalmi.photo-report.v1');
  localStorage.removeItem('yerushalmi.materials-report.v1');
  document.documentElement.classList.remove('weddings-theme');
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  TestBed.resetTestingModule();
});
it('prefills wedding, hides photos for songs, and applies and removes coupons on Premium', () => {
  setup();
  const f = TestBed.createComponent(ConfiguratorComponent),
    c = f.componentInstance;
  c.select('song_only');
  f.detectChanges();
  expect(c.occasion).toBe('wedding');
  const menu = f.nativeElement.querySelector('.occasion-menu');
  expect(menu.open).toBe(false);
  menu.querySelector('summary').click();
  expect(menu.open).toBe(true);
  expect(menu.querySelectorAll('button')).toHaveLength(c.occasions.length);
  expect(menu.querySelector('[aria-pressed=true]').textContent.trim()).toBe('חתונה');
  expect(f.nativeElement.querySelector('[name=occasion]')).toBeNull();
  expect(f.nativeElement.querySelector('input[type=file]')).toBeNull();
  c.coupon = 'BACKSTAGE';
  c.select('premium');
  f.detectChanges();
  expect(c.estimate.total).toBe(1380);
  expect(f.nativeElement.textContent).toContain('35–45');
  expect(f.nativeElement.textContent).toContain('בפזמונים');
  expect(f.nativeElement.querySelector('[name=coupon]')).toBeTruthy();
  const inquiry = f.nativeElement.textContent;
  expect(inquiry.indexOf('איך נחזור אליכם?')).toBeLessThan(inquiry.indexOf('בקשות מיוחדות'));
  expect(inquiry.indexOf('בקשות מיוחדות')).toBeLessThan(
    inquiry.indexOf(f.nativeElement.querySelector('label[for=couponCode]').textContent.trim()),
  );
  f.nativeElement.querySelector('.coupon-row button').click();
  f.detectChanges();
  expect(c.estimate).toMatchObject({ total: 1104, subtotal: 1380, couponCode: 'BACKSTAGE' });
  f.nativeElement.querySelector('.coupon-row button').click();
  f.detectChanges();
  expect(c.estimate.total).toBe(1380);
  c.select('video_new_song');

  f.detectChanges();
  expect(f.nativeElement.textContent).toContain('55–75');
});
it('sends the entered email address during the local pilot', async () => {
  setup();
  const original = { ...environment };
  try {
    Object.assign(environment, { apiBaseUrl: '/pilot-api' });
    localStorage.setItem('yerushalmi.inquiry.v1', JSON.stringify({
      product: 'premium', experience: 'weddings',
      fields: { email: 'other@example.test', name: 'Test', phone: '0501234567', flexible: true, consent: true },
    }));
    const send = vi.fn().mockResolvedValue(Response.json({ reference: '10001', created: true }));
    vi.stubGlobal('fetch', send);
    const f = TestBed.createComponent(ConfiguratorComponent);
    f.detectChanges();
    expect(f.nativeElement.querySelector('input[name=email]').readOnly).toBe(false);
    await f.componentInstance.submit();
    expect(JSON.parse(send.mock.calls[0][1].body).email).toBe('other@example.test');
    const area = TestBed.createComponent(Area);
    area.detectChanges();
    expect(area.componentInstance.email).toBe('');
    expect(area.nativeElement.querySelector('input[name=email]').readOnly).toBe(false);
    area.destroy();
  } finally {
    Object.assign(environment, original);
  }
});
it('keeps one request key on retry and sends one lead event without private data', async () => {
  setup();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ reference: '10001', total: 180, created: true }));
  vi.stubGlobal('fetch', fetch);
  const c = TestBed.createComponent(ConfiguratorComponent).componentInstance;
  c.select('song_only');
  c.name = 'Private Name';
  c.email = 'test@example.test';
  c.phone = '0501234567';
  c.consent = true;
  c.flexible = true;
  await c.submit();
  expect(c.error()).toContain('503');
  await Promise.all([c.submit(), c.submit()]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetch.mock.calls[0][1].body).request).toEqual(
    JSON.parse(fetch.mock.calls[1][1].body).request,
  );
  expect(track.mock.calls.filter((x) => x[0] === 'generate_lead')).toHaveLength(1);
  expect(track.mock.calls.find((x) => x[0] === 'generate_lead')?.[1]).toMatchObject({
    quoted_price_ils: 180,
    product_id: 'song_only',
  });
  expect(JSON.stringify(track.mock.calls)).not.toContain(c.name);
  expect(track.mock.calls.find((x) => x[0] === 'generate_lead')?.[2]?.eventId).not.toBe('10001');
});
it('reports a lead after a lost success response and a created=false retry', async () => {
  setup();
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(Response.json({ reference: '10001', total: 180, created: false }));
  vi.stubGlobal('fetch', fetch);
  const c = TestBed.createComponent(ConfiguratorComponent).componentInstance;
  c.select('song_only');
  c.name = 'Private Name';
  c.email = 'test@example.test';
  c.phone = '0501234567';
  c.consent = true;
  c.flexible = true;
  await c.submit();
  expect(c.result()).toBeNull();
  await c.submit();
  expect(track.mock.calls.filter((x) => x[0] === 'generate_lead')).toHaveLength(1);
  expect(JSON.stringify(track.mock.calls)).not.toContain('10001');
});
it('separates configurator entry from the first inquiry change and skips recounting a restored draft', () => {
  setup();
  const first = TestBed.createComponent(ConfiguratorComponent).componentInstance;
  first.start();
  first.start();
  expect(track.mock.calls.filter((x) => x[0] === 'configurator_entry')).toHaveLength(1);
  expect(track.mock.calls.filter((x) => x[0] === 'inquiry_started')).toHaveLength(0);
  first.select('song_only');
  first.markInquiryStarted();
  const names = track.mock.calls.map((x) => x[0]);
  expect(names.indexOf('select_product')).toBeLessThan(names.indexOf('inquiry_started'));
  expect(track.mock.calls.filter((x) => x[0] === 'inquiry_started')).toHaveLength(1);
  expect(track.mock.calls.find((x) => x[0] === 'select_product')?.[1]).toMatchObject({
    product_id: 'song_only',
    entry: 'configurator_card',
  });
  first.name = 'Draft Name';
  first.persistDraft();
  first.select('premium');
  expect(track.mock.calls.filter((x) => x[0] === 'inquiry_started')).toHaveLength(1);
  track.mockClear();
  const restored = TestBed.createComponent(ConfiguratorComponent).componentInstance;
  restored.start();
  restored.markInquiryStarted();
  expect(track.mock.calls.filter((x) => x[0] === 'inquiry_started')).toHaveLength(0);
  expect(track.mock.calls.find((x) => x[0] === 'configurator_entry')?.[1]).toMatchObject({
    resumed: true,
    product_id: 'song_only',
  });
});
it('starts an inquiry from a field change before a package is chosen', () => {
  setup();
  const c = TestBed.createComponent(ConfiguratorComponent).componentInstance;
  c.start();
  c.markInquiryStarted();
  expect(track.mock.calls.filter((x) => x[0] === 'inquiry_started')).toHaveLength(1);
  expect(track.mock.calls.find((x) => x[0] === 'inquiry_started')?.[1]).toMatchObject({
    experience: 'weddings',
  });
  expect(track.mock.calls.find((x) => x[0] === 'inquiry_started')?.[1].product_id).toBeUndefined();
  c.select('song_only');
  expect(track.mock.calls.filter((x) => x[0] === 'inquiry_started')).toHaveLength(1);
});
it('reports photo milestones from stored timestamps and does not recount after deletion', async () => {
  setup();
  const c = TestBed.createComponent(Photos).componentInstance;
  c.project = {
    id: 'test',
    status: 'inquiry',
    count: 0,
    experience: 'clips',
    product: 'video_new_song',
    photo_legacy: false,
  } as Project;
  const fetch = vi.fn(async (url: string) => {
    if (String(url).endsWith('/photos'))
      return Response.json({
        photos: [],
        photo_started_at: '2026-01-02T00:00:00.000Z',
        photo_completed_at: '2026-01-02T01:00:00.000Z',
        photo_legacy: false,
      });
    return Response.json({});
  });
  vi.stubGlobal('fetch', fetch);
  await c.refresh();
  await c.refresh();
  expect(track.mock.calls.filter((x) => x[0] === 'photo_collection_started')).toHaveLength(1);
  expect(track.mock.calls.filter((x) => x[0] === 'photo_collection_completed')).toHaveLength(1);
  c.ngOnDestroy();
});
it('records a blocked submit without sending field values', async () => {
  setup();
  const c = TestBed.createComponent(ConfiguratorComponent).componentInstance;
  c.select('song_only');
  await c.submit();
  expect(track.mock.calls.some((x) => x[0] === 'configurator_submit_attempt')).toBe(true);
  expect(track.mock.calls.some((x) => x[0] === 'configurator_validation_failed')).toBe(true);
  expect(JSON.stringify(track.mock.calls)).not.toContain('@');
});
it('restores details, tracks saves and keeps local edits after a conflicting write', async () => {
  setup();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ version: 1, updated_at: new Date() }))
    .mockResolvedValueOnce(new Response(null, { status: 409 }));
  vi.stubGlobal('fetch', fetch);
  const f = TestBed.createComponent(Area);
  const c = f.componentInstance;
  const project = {
    id: 'test',
    data: { story: 'A memory' },
    version: 0,
    product: 'song_only',
    status: 'inquiry',
    updated_at: '2026-01-01',
  } as Project;
  c.open(project);
  expect(c.d.story).toBe('A memory');
  c.d.people = 'Someone';
  c.change();
  await c.save();
  expect(project.version).toBe(1);
  c.d.story = 'My edits';
  c.change();
  await c.save();
  expect(c.conflict).toBe(true);
  expect(c.d.story).toBe('My edits');
  expect(c.dirty).toBe(true);
});
it('drops private fields and collection fragments', () => {
  expect(
    sanitizeParams({ project_id: 'private', collection_token: 'secret', note: 'private' }),
  ).toEqual({});
  expect(sanitizeTrackedUrl('https://example.test/collect#private')).toBe(
    'https://example.test/collect',
  );
  expect(sanitizeTrackedUrl('https://example.test/clips/projects/private?utm_source=private')).toBe(
    'https://example.test/clips/projects',
  );
});

it('retains selected photos until permission and starts uploading only once', async () => {
  setup();
  const c = TestBed.createComponent(Photos).componentInstance;
  const upload = vi.spyOn(c, 'upload').mockResolvedValue(undefined);
  vi.spyOn(c, 'refreshGuest').mockResolvedValue(undefined);
  const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
  c.contributor = 'Demo';
  c.guestSlots = 1;
  c.choose([file]);
  expect(upload).not.toHaveBeenCalled();
  expect(c.waiting).toHaveLength(1);
  c.rights = true;
  await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  c.pumpUploads();
  expect(upload).toHaveBeenCalledTimes(1);
});

it('asks before adding photos with an existing name and can apply one answer to the rest', () => {
  setup();
  const f = TestBed.createComponent(Photos);
  const c = f.componentInstance;
  f.detectChanges();
  const dialog = f.nativeElement.querySelector('dialog[aria-labelledby="duplicate-heading"]');
  dialog.showModal = vi.fn(() => (dialog.open = true));
  dialog.close = vi.fn(() => (dialog.open = false));
  const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
  c.choose([photo('a.jpg'), photo('b.jpg'), photo('c.jpg')]);
  expect(dialog.showModal).not.toHaveBeenCalled();
  const batch = [photo('A.jpg'), photo('d.jpg'), photo('b.jpg'), photo('c.jpg')];
  c.choose(batch);
  f.detectChanges();
  expect(dialog.open).toBe(true);
  expect(c.waiting).toHaveLength(3);
  expect(dialog.textContent).toContain('A.jpg');
  expect(c.moreDuplicates).toBe(2);
  c.resolveDuplicate(true);
  expect(c.duplicate).toBe(batch[2]);
  c.duplicateForAll = true;
  c.resolveDuplicate(false);
  expect(dialog.open).toBe(false);
  expect(c.waiting.slice(3)).toEqual([batch[0], batch[1]]);
  c.choose([photo('d.jpg')]);
  c.skipDuplicates();
  expect(c.waiting).toHaveLength(5);
  f.destroy();
});

it('shows four packages and a single price with no length selection', () => {
  setup();
  const f = TestBed.createComponent(ConfiguratorComponent);
  f.detectChanges();
  const cards = f.nativeElement.querySelectorAll('.pick-card');
  expect(f.nativeElement.querySelectorAll('.pick-card img')).toHaveLength(4);
  cards[2].click();
  f.detectChanges();
  const options = f.nativeElement.querySelectorAll('.length-choice__card');
  expect(options).toHaveLength(0);
  expect(f.componentInstance.estimate.total).toBe(840);
  cards[3].click();
  f.detectChanges();
  expect(f.componentInstance.estimate.total).toBe(1380);
});

it('localizes saved event labels and preserves a custom description', () => {
  setup();
  const area = TestBed.createComponent(Area).componentInstance;
  expect(area.occasionLabel('Birthday')).toBe('יום הולדת');
  expect(area.occasionLabel('Family trip 2026')).toBe('Family trip 2026');
});

it('lists incomplete fields together and does not send an incomplete inquiry', async () => {
  setup();
  TestBed.overrideProvider(CONFIGURATOR_EXPERIENCE_MODE, { useValue: 'clips' });
  const f = TestBed.createComponent(ConfiguratorComponent);
  const c = f.componentInstance;
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  c.select('premium');
  f.detectChanges();
  expect(f.nativeElement.querySelector('[name=occasion]')).toBeNull();
  await c.submit();
  f.detectChanges();
  const hint = f.nativeElement.querySelector('#inquiry-hint');
  for (const field of ['סוג האירוע', 'תאריך', 'שם', 'טלפון', 'מייל', 'תקנון'])
    expect(hint.textContent).toContain(field);
  expect(fetch).not.toHaveBeenCalled();
  f.nativeElement.querySelector('.occasions button:last-of-type').click();
  f.detectChanges();
  expect(f.nativeElement.querySelector('[name=occasion]').placeholder).toBe(
    'כתבו כאן את סוג האירוע',
  );
});

it('keeps the draft in memory across the wedding switch without putting contact data in history', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: AnalyticsService, useValue: { track } },
      provideRouter(
        ['clips', 'weddings'].map((path) => ({
          path,
          component: ConfiguratorComponent,
          providers: [PackageChoice, { provide: CONFIGURATOR_EXPERIENCE_MODE, useValue: path }],
        })),
      ),
    ],
  });
  const harness = await RouterTestingHarness.create();
  const source = await harness.navigateByUrl('/clips', ConfiguratorComponent);
  source.select('video_new_song');
  const fields = {
    name: 'Sample Name',
    email: 'sample@example.test',
    phone: '0501234567',

    date: '2030-10-20',
    description: 'Sample details',
    consent: true,
    coupon: 'SAMPLE',
  };
  Object.assign(source, fields);
  harness.detectChanges();
  const wedding = source.occasions.find((o) => o.id === 'wedding')!;
  await source.chooseOccasion(
    wedding,
    harness.routeNativeElement!.querySelector('.occasions button')!,
  );
  harness.detectChanges();
  expect(TestBed.inject(Router).url).toBe('/weddings');
  expect(harness.routeDebugElement!.componentInstance).toMatchObject({
    ...fields,
    product: 'video_new_song',
    occasion: 'wedding',
  });
  expect(JSON.stringify(history.state)).not.toContain(fields.email);

  const destination = harness.routeDebugElement!.componentInstance as ConfiguratorComponent;
  const birthday = destination.occasions.find((o) => o.id === 'birthday')!;
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
  const animate = vi.fn(() => ({ finished: Promise.resolve() }));
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
  try {
    await destination.chooseOccasion(
      birthday,
      harness.routeNativeElement!.querySelector('summary')!,
    );
    harness.detectChanges();
    expect(animate).toHaveBeenCalledTimes(2);
    expect(TestBed.inject(Router).url).toBe('/clips');
    expect(harness.routeDebugElement!.componentInstance).toMatchObject({
      ...fields,
      product: 'video_new_song',
      selectedOccasion: 'birthday',
    });
    expect(document.querySelector('.occasion-wave')).toBeNull();
  } finally {
    if (original) Object.defineProperty(HTMLElement.prototype, 'animate', original);
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  }
});

it('restores the draft and clears it only on successful submission', async () => {
  setup();
  const f = TestBed.createComponent(ConfiguratorComponent);
  const c = f.componentInstance;
  c.select('video_new_song');
  Object.assign(c, {
    name: 'Sample',
    phone: '0501234567',
    email: 'sample@example.test',
    flexible: true,
    consent: true,
  });
  f.detectChanges();
  c.persistDraft();
  f.destroy();
  const restored = TestBed.createComponent(ConfiguratorComponent).componentInstance;
  expect(restored.name).toBe('Sample');
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ created: true, total: 840, reference: '10004' })),
  );
  await restored.submit();
  expect(localStorage.getItem('yerushalmi.inquiry.v1')).toBeTruthy();
  await restored.submit();
  expect(localStorage.getItem('yerushalmi.inquiry.v1')).toBeNull();
});

it('stages photos even when permission was already granted and shows uploader counts', () => {
  setup();
  const c = TestBed.createComponent(Photos).componentInstance;
  const send = vi.spyOn(c, 'send').mockImplementation(() => {});
  c.project = { id: 'test' } as Project;
  c.rights = true;
  vi.spyOn(c, 'upload').mockImplementation(() => new Promise(() => {}));
  c.choose([new File(['test'], 'sample.jpg', { type: 'image/jpeg' })]);
  expect(c.gallery[0].status === 'pending' || c.gallery[0].status === 'uploading').toBe(true);
  c.removeById(c.gallery[0].id);
  expect(c.waiting).toHaveLength(0);
  const photo = {
    id: '1',
    shared: true,
    contributor: 'Demo',
    version: 0,
    filename: 'demo.jpg',
    note: '',
    favorite: false,
    position: 1,
  };
  c.photos = [photo, { ...photo, id: '2' }];
  expect(c.contributors).toEqual([{ name: 'מאת Demo', count: 2 }]);
});

it('keeps the submitted guest photo visible with its contributor and no removal action', async () => {
  setup();
  const fixture = TestBed.createComponent(Photos);
  const c = fixture.componentInstance;
  c.contributor = 'Guest';
  c.guestSlots = 3;
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ saved: 48, max: 50, remaining: 2 })));
  c.rights = true;
  c.valid = true;
  vi.spyOn(c, 'refreshList').mockImplementation(() => {});
  vi.spyOn(c, 'upload').mockResolvedValue(undefined);
  const file = new File(['photo'], 'test.jpg', { type: 'image/jpeg' });
  c.choose([file]);
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).not.toContain('ביטול הבחירה');
  expect(fixture.nativeElement.textContent).not.toContain('הערה לתמונות');
  expect(fixture.nativeElement.textContent).not.toContain('שמירת תמונות');
  expect(c.gallery).toHaveLength(1);
  await vi.waitFor(() => expect(c.gallery[0]).toMatchObject({ readOnly: true, uploader: 'מאת Guest' }));
  expect(c.guestSlots).toBe(2);
  expect(c.guestPickerLimit - c.gallery.length).toBe(2);
});

it('shows overall progress while photos are being saved', async () => {
  setup();
  const fixture = TestBed.createComponent(Photos);
  const c = fixture.componentInstance;
  c.contributor = 'Guest';
  c.guestSlots = 3;
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ saved: 2, max: 50, remaining: 48 })));
  c.rights = true;
  c.valid = true;
  vi.spyOn(c, 'refreshList').mockImplementation(() => {});
  let finish = () => {};
  const upload = vi
    .spyOn(c, 'upload')
    .mockResolvedValueOnce(undefined)
    .mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
  c.choose(['a.jpg', 'b.jpg'].map((name) => new File(['photo'], name, { type: 'image/jpeg' })));
  fixture.detectChanges();
  await vi.waitFor(() => expect(upload).toHaveBeenCalled());
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toMatch(/מעלים|Uploading|כל התמונות נשמרו|All photos saved/);
  finish();
  await vi.waitFor(() => expect(c.uploadingNow).toBe(0));
  fixture.destroy();
});

it('removes a saved photo automatically and offers undo', async () => {
  setup();
  const fixture = TestBed.createComponent(Photos);
  const c = fixture.componentInstance;
  c.project = { id: 'test', status: 'inquiry', count: 1 } as Project;
  c.rights = true;
  c.valid = true;
  vi.spyOn(c, 'refreshList').mockImplementation(() => {});
  const photo = {
    id: '1',
    shared: false,
    contributor: '',
    version: 0,
    filename: 'demo.jpg',
    note: '',
    favorite: false,
    position: 1,
  };
  c.photos = [photo];
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('button.upload-action')).toBeNull();
  expect(fixture.nativeElement.textContent).toContain('התמונות נשמרות אוטומטית');
  const fetch = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal('fetch', fetch);
  c['stageRemoval'](photo);
  fixture.detectChanges();
  expect(c.visiblePhotos).toHaveLength(0);
  expect(fixture.nativeElement.textContent).toContain('ביטול');
  c.undoRemoval();
  expect(c.visiblePhotos).toHaveLength(1);
  c['stageRemoval'](photo);
  await c['persistRemoval'](photo);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    id: 'test',
    photo: '1',
    remove: true,
  });
  expect(c.pendingRemovals).toHaveLength(0);
  fixture.destroy();
});

it('persists every photo removed during the undo window', async () => {
  setup();
  const fixture = TestBed.createComponent(Photos);
  const c = fixture.componentInstance;
  c.project = { id: 'test', status: 'inquiry', count: 2 } as Project;
  c.rights = true;
  c.valid = true;
  vi.spyOn(c, 'refreshList').mockImplementation(() => {});
  const photos = [1, 2].map((n) => ({
    id: String(n),
    shared: false,
    contributor: '',
    version: 0,
    filename: `demo-${n}.jpg`,
    note: '',
    favorite: false,
    position: n,
  }));
  c.photos = photos;
  fixture.detectChanges();
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(Response.json({})));
  vi.stubGlobal('fetch', fetch);
  vi.useFakeTimers();
  c['stageRemoval'](photos[0]);
  c['stageRemoval'](photos[1]);
  expect(c.visiblePhotos).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(6000);
  expect(fetch.mock.calls.map((call) => JSON.parse(call[1].body).photo).sort()).toEqual(['1', '2']);
  expect(c.pendingRemovals).toHaveLength(0);
  vi.useRealTimers();
  fixture.destroy();
});

it('asks before removing a sequenced photo and removes other photos immediately', () => {
  setup();
  const fixture = TestBed.createComponent(Photos);
  const c = fixture.componentInstance;
  c.project = { id: 'test', status: 'inquiry', count: 2 } as Project;
  c.rights = true;
  c.valid = true;
  vi.spyOn(c, 'refreshList').mockImplementation(() => {});
  const photo = {
    id: '1',
    shared: false,
    contributor: '',
    version: 0,
    filename: 'demo.jpg',
    note: '',
    favorite: false,
    position: 1,
  };
  c.photos = [photo, { ...photo, id: '2', filename: 'other.jpg', position: 2 }];
  c.order = ['1'];
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('details.photo-order').open).toBe(false);
  expect(fixture.nativeElement.textContent).toContain(
    'הסדר שתבחרו יקבע את סדר הסרטונים שמבוססים על התמונות בקליפ',
  );
  expect(fixture.nativeElement.textContent).toContain('הסידור לא חובה');
  const dialog = fixture.nativeElement.querySelector('dialog.project-dialog');
  dialog.showModal = vi.fn(() => (dialog.open = true));
  expect(fixture.nativeElement.textContent).toContain('התמונה תוסר גם מסדר התמונות שבחרתם.');
  expect(fixture.nativeElement.textContent).not.toContain('הקובץ המקורי במכשיר');
  c.removeById('2');
  expect(c.pendingRemovals.map((item) => item.id)).toEqual(['2']);
  expect(dialog.showModal).not.toHaveBeenCalled();
  c.removeById('1');
  expect(dialog.showModal).toHaveBeenCalled();
  expect(c.pendingRemovals.map((item) => item.id)).toEqual(['2']);
  fixture.destroy();
});

it('opens photo ordering before loading its thumbnails', async () => {
  setup();
  const fixture = TestBed.createComponent(Photos);
  const c = fixture.componentInstance;
  c.project = { id: 'test', status: 'inquiry', count: 1 } as Project;
  c.valid = true;
  vi.spyOn(c, 'refreshList').mockImplementation(() => {});
  c.photos = [
    {
      id: '1',
      shared: false,
      contributor: '',
      version: 0,
      filename: 'demo.jpg',
      note: '',
      favorite: false,
      position: 1,
      url: 'blob:full',
      thumb: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
    },
  ];
  fixture.detectChanges();
  const panel: HTMLDetailsElement = fixture.nativeElement.querySelector('details.photo-order');
  expect(panel.querySelector('.thumbs')).toBeNull();
  panel.open = true;
  panel.dispatchEvent(new Event('toggle'));
  fixture.detectChanges();
  expect(panel.querySelector('.thumbs canvas')).toBeTruthy();
  const order = fixture.debugElement.query((node) => node.name === 'app-photo-order').componentInstance;
  order.pick('1');
  expect(order.positions.get('1')).toBe(1);
  fixture.destroy();
});

it('shows the recommended photo range to contributors and stops selection when full', async () => {
  setup();
  const limits = { min: 30, range: '35–45', max: 50 };
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ saved: 47, max: 50, limits, remaining: 3 }))
    .mockResolvedValueOnce(Response.json({ saved: 50, max: 50, limits, remaining: 0 }));
  vi.stubGlobal('fetch', fetch);
  const f = TestBed.createComponent(Photos);
  f.componentInstance.token = 'guest';
  f.detectChanges();
  await vi.waitFor(() => expect(f.componentInstance.guestLimits).toEqual(limits));
  f.detectChanges();
  const quota = () => f.nativeElement.querySelector('.guest-quota').textContent;
  expect(quota()).toContain(f.componentInstance.quantities(limits));
  expect(quota()).toContain('הועלו עד כה 47 תמונות לפרויקט. אפשר להעלות עד 3 תמונות נוספות.');
  expect(quota()).not.toMatch(/סך הכול נשמרו|Saved across the project/);
  expect(f.componentInstance.guestPickerLimit).toBe(3);
  const nameField = f.nativeElement.querySelector('.contributor-name').textContent;
  expect(nameField).toContain('השם שלכם');
  expect(nameField).toContain('כדי שיוצר הפרויקט יידע מי העלה את התמונות.');
  f.componentInstance.refreshList();
  await vi.waitFor(() => expect(f.componentInstance.guestFull).toBe(true));
  f.detectChanges();
  expect(quota()).toContain(f.componentInstance.quantities(limits));
  expect(quota()).toMatch(/המכסה מלאה|collection is full/);
  expect(quota()).toContain('הועלו עד כה 50 תמונות לפרויקט.');
  f.destroy();
});
it('names the project recipients in the contributor heading', async () => {
  setup();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () =>
      Response.json({ saved: 29, max: 90, remaining: 61, recipients: ['דנה', 'יוסי'] }),
    ),
  );
  const f = TestBed.createComponent(Area);
  const c = f.componentInstance;
  c.collection = true;
  c.token = 'guest';
  expect(c.collectionTitle).toBe('אוספים תמונות יחד');
  f.detectChanges();
  await vi.waitFor(() => expect(c.recipients).toEqual(['דנה', 'יוסי']));
  f.detectChanges();
  expect(f.nativeElement.querySelector('h1').textContent).toBe('אוספים תמונות יחד עבור דנה ויוסי');
  expect(f.nativeElement.querySelector('.guest-quota').textContent).toContain('55–75');
  c.recipients = ['נועה'];
  expect(c.collectionTitle).toBe('אוספים תמונות יחד עבור נועה');
  c.recipients = ['Dana', 'Yossi'];
  expect(c.collectionTitle).toBe('אוספים תמונות יחד עבור Dana ו־Yossi');
  f.destroy();
});
it('updates the personal-area received count after a background photo refresh', async () => {
  setup();
  const c = TestBed.createComponent(Photos).componentInstance;
  c.project = { id: 'test', status: 'inquiry', count: 0 } as Project;
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json([
          {
            id: 'guest-1',
            shared: true,
            contributor: 'Guest',
            version: 0,
            filename: 'guest.jpg',
            note: '',
            favorite: false,
            position: 1,
          },
        ]),
      )
      .mockResolvedValue(new Response('', { status: 404 })),
  );
  await c.refresh(true);
  expect(c.receivedCount).toBe(1);
  expect(c.project.count).toBe(1);
});

it('shows open panels, restores sharing, and asks before locking a partial collection', async () => {
  setup();
  vi.stubGlobal('scrollTo', vi.fn());
  const project = {
    id: 'test',
    reference: '10001',
    product: 'video_new_song',
    occasion: 'wedding',
    status: 'inquiry',
    experience: 'weddings',
    limits: { min: 50, max: 90 },
    count: 0,
    estimate: 840,
    confirmed: null,
    version: 1,
    token: 'abc',
    data: {},
    updated_at: '2026-01-01',
  } as Project;
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([project]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', fetch);

  const f = TestBed.createComponent(Area),
    c = f.componentInstance;
  await vi.waitFor(() => expect(c.projects).toHaveLength(1));
  f.nativeElement.querySelector('button.row').click();
  f.detectChanges();
  await vi.waitFor(() => expect(c.photos()?.valid).toBe(true));
  f.detectChanges();
  expect(f.nativeElement.querySelector('.event-details').open).toBe(false);
  expect(f.nativeElement.querySelector('fieldset details')).toBe(
    f.nativeElement.querySelector('.event-details'),
  );
  expect(f.nativeElement.textContent).toContain('לא כל השדות הם חובה');
  expect(f.nativeElement.textContent.indexOf('לא כל השדות הם חובה')).toBeLessThan(
    f.nativeElement.textContent.indexOf('פרטי האירוע'),
  );
  expect(f.nativeElement.querySelector('.share-panel').open).toBe(false);
  expect(c.d).toMatchObject({ format: 'landscape', subtitles: 'full', karaoke: 'off' });
  expect(f.nativeElement.textContent).not.toContain('איך הוגים');
  expect(f.nativeElement.textContent).toContain('מי מכין את הקליפ?');
  expect(f.nativeElement.textContent).not.toContain('שם בן/בת הזוג הראשון/ה');
  c.d.creator = 'friends';
  f.changeDetectorRef.markForCheck();
  f.detectChanges();
  expect(f.nativeElement.textContent).toContain('שם בן/בת הזוג הראשון/ה');
  const story = f.nativeElement.querySelectorAll('fieldset details')[1].textContent;
  expect(story.indexOf('איזה אופי תרצו לשיר?')).toBeLessThan(story.indexOf('כמה זמן הם יחד'));
  expect(story).toContain('איך הם הכירו');
  expect(story).toContain('איזה סיפור ממחיש');
  expect(f.nativeElement.querySelector('.extras').open).toBe(false);
  const music = f.nativeElement.querySelector('.tone-grid--styles').closest('details');
  const render = () => {
    f.changeDetectorRef.markForCheck();
    f.detectChanges();
  };
  expect(music.querySelectorAll('.language-choice')).toHaveLength(2);
  c.d.genres = ['אחר'];
  c.d.customStyle = 'פאנק';
  render();
  const field = music.querySelector('input[maxlength="120"]');
  expect(field.closest('label').textContent).not.toContain('רשות');
  c.d.genres = ['אחר', 'פופ'];
  render();
  expect(music.querySelector('input[maxlength="120"]')).toBe(field);
  expect(field.closest('label').textContent).toContain('רשות');
  const order = Array.from(music.querySelectorAll('.tone-grid, input'));
  expect(order).toEqual([
    music.querySelector('.tone-grid--styles'),
    field,
    music.querySelector('input[maxlength="500"]'),
    music.querySelector('.tone-grid--voices'),
  ]);
  const previousVoice = c.d.voice;
  const playVoice = vi.spyOn(c.player, 'playVoice').mockImplementation(() => {});
  const save = vi.spyOn(c, 'change').mockImplementation(() => {});
  music.querySelector('.tone-grid--voices .tone-tile').click();
  expect(c.d.voice).toBe('male');
  expect(playVoice).toHaveBeenCalledWith('male');
  save.mockRestore();
  c.d.voice = previousVoice;
  c.d.genres = ['פופ'];
  render();
  expect(music.querySelector('input[maxlength="120"]')).toBeNull();
  expect(c['pack']().customStyle).toBe('');
  c.d.customStyle = '';
  const dialog = f.nativeElement.querySelector('dialog.finish-dialog');
  dialog.showModal = vi.fn(() => (dialog.open = true));
  dialog.close = vi.fn(() => (dialog.open = false));
  expect(f.nativeElement.querySelector('.link-box input').value).toContain('/collect#abc');
  expect(f.nativeElement.querySelector('#finish-tip').textContent).toContain('50');
  const share = vi.fn();
  vi.stubGlobal('open', share);
  c.photos()!.whatsapp();
  const message = new URL(share.mock.calls[0][0]).searchParams.get('text');
  expect(message).toContain('תמונות לקליפ');
  expect(message).toContain('/collect#abc');
  c.d.partner1Name = 'דנה';
  c.d.partner2Name = 'יוסי';
  render();
  c.photos()!.whatsapp();
  expect(new URL(share.mock.calls.at(-1)![0]).searchParams.get('text')).toContain(
    'לקליפ עבור דנה ויוסי',
  );
  c.d.partner1Name = '';
  c.d.partner2Name = '';
  render();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await c.photos()!.copy();
  render();
  const copyButton = f.nativeElement.querySelector('.link-box button');
  expect(writeText).toHaveBeenCalledWith(c.photos()!.link);
  expect(copyButton.textContent.trim()).toBe('הועתק');
  expect(copyButton.classList.contains('copied')).toBe(true);
  expect(c.photos()!.message).toBe('');
  const finish = f.nativeElement.querySelector('[aria-describedby="finish-tip"]');
  expect(finish.getAttribute('aria-disabled')).toBe('true');
  finish.click();
  f.detectChanges();
  expect(f.nativeElement.querySelector('#finish-tip').textContent).toContain('שמות');
  expect(dialog.showModal).not.toHaveBeenCalled();
  Object.assign(c.d, {
    creator: 'friends',
    story: 'story',
    people: 'couple',
    partner1Name: 'דנה',
    partner2Name: 'יוסי',
    about1: 'אוהבת לטייל',
    about2: 'מבשל מצוין',
    howMet: 'הכירו בטיול',
    lifeTogether: 'אוהבים שבת בבוקר',
    loveAbout: 'הסבלנות וההומור',
    memorable: 'שבת בבוקר במטבח',
    wish: 'שתמשיכו לבחור זה בזה',
    mood: 'mix',
    genres: ['אחר', 'פופ'],
    voice: 'both',
    rights: true,
    videoReviewed: true,
  });
  f.changeDetectorRef.markForCheck();
  f.detectChanges();
  expect(finish.getAttribute('aria-disabled')).toBe('true');
  expect(f.nativeElement.querySelector('#finish-tip').textContent).toContain('תמונות');
  finish.click();
  expect(dialog.showModal).not.toHaveBeenCalled();
  c.current!.count = 50;
  f.changeDetectorRef.markForCheck();
  f.detectChanges();
  expect(finish.getAttribute('aria-disabled')).toBe('false');
  finish.click();
  expect(dialog.open).toBe(true);
  dialog.querySelector('button').click();
  expect(c.current).toBeDefined();
  expect(dialog.open).toBe(false);
  finish.click();
  dialog.querySelector('button.primary').click();
  await vi.waitFor(() => expect(c.current).toBeUndefined());
  expect(c.current).toBeUndefined();
  expect(c.projects![0].status).toBe('ready');
  expect(JSON.parse(fetch.mock.calls.at(-1)![1].body).allowMissingPhotos).toBeUndefined();
});
it('orders a subset by selection and movement', () => {
  setup();
  const p = TestBed.createComponent(Photos).componentInstance;
  p.orderChange.subscribe((ids) => (p.order = ids));
  p.pick('a');
  p.pick('b');
  p.pick('c');
  p.move('c', 0);
  p.pick('a');
  expect(p.order).toEqual(['c', 'b']);
});

it('applies only on request and removes the discount from the inquiry', () => {
  setup();
  const f = TestBed.createComponent(ConfiguratorComponent);
  const c = f.componentInstance;
  c.select('video_new_song');
  const base = c.estimate.total;
  c.coupon = 'BACKSTAGE';
  f.detectChanges();
  expect(c.estimate.total).toBe(base);
  const click = () => {
    f.nativeElement.querySelector('.coupon-row button').click();
    f.detectChanges();
  };
  click();
  expect(c.estimate.total).toBe(base * 0.8);
  expect(f.nativeElement.querySelector('.estimate del').textContent).toContain(
    c.currency.format(base),
  );
  expect(f.nativeElement.querySelector('.estimate > bdi').textContent).toContain(
    c.currency.format(base * 0.8),
  );
  expect(c.snapshot().fields.couponApplied).toBe(true);
  click();
  expect(c.estimate.total).toBe(base);
  expect(c.estimate.couponCode).toBeFalsy();
  expect(f.nativeElement.querySelector('.estimate del')).toBeNull();
  expect(c.coupon).toBe('');
});

it('keeps personal-area login blocked until the email is valid', async () => {
  setup();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
  const f = TestBed.createComponent(Area);
  await vi.waitFor(() => expect(f.componentInstance.busy).toBe(false));
  f.detectChanges();
  const form = f.nativeElement.querySelector('form');
  expect(form.hasAttribute('novalidate')).toBe(true);
  const button = form.querySelector('button.primary');
  expect(button.getAttribute('aria-disabled')).toBe('true');
  f.componentInstance.email = 'harel.red@gmail.comT';
  f.changeDetectorRef.markForCheck();
  f.detectChanges();
  expect(button.getAttribute('aria-disabled')).toBe('true');
  expect(button.parentElement.classList.contains('login-submit--tip')).toBe(false);
  button.click();
  f.detectChanges();
  expect(button.parentElement.classList.contains('login-submit--tip')).toBe(true);
  expect(f.nativeElement.querySelector('#login-tip').textContent).toContain(
    'נא להזין כתובת מייל תקינה',
  );
  expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining('/login'), expect.anything());
  f.componentInstance.email = 'sample@example.test';
  f.componentInstance.code = '0421';
  f.changeDetectorRef.markForCheck();
  f.detectChanges();
  expect(button.getAttribute('aria-disabled')).toBe('false');
});

it('tells the user when the sign-in email has no inquiry', async () => {
  setup();
  const request = vi.fn().mockResolvedValueOnce(new Response('', { status: 401 }));
  vi.stubGlobal('fetch', request);
  const f = TestBed.createComponent(Area);
  const area = f.componentInstance;
  await vi.waitFor(() => expect(area.busy).toBe(false));
  area.email = 'nobody@example.test';
  request.mockResolvedValueOnce(Response.json({ unknown: true }));
  await area.login(false);
  f.detectChanges();
  expect(area.sent).toBe(false);
  expect(f.nativeElement.querySelector('#unknown-email').textContent).toContain('לא מצאנו פנייה');
  expect(f.nativeElement.querySelector('#unknown-email a').getAttribute('href')).toBe(
    area.home + '#configurator',
  );
  f.destroy();
});

it('loads stored photo previews in batches', async () => {
  setup();
  const c = TestBed.createComponent(Photos).componentInstance;
  c.project = { id: 'test', status: 'inquiry', count: 0 } as Project;
  const list = Array.from({ length: 10 }, (_, i) => ({
    id: 'p' + i,
    shared: false,
    contributor: '',
    version: 0,
    filename: i + '.jpg',
    note: '',
    favorite: false,
    position: i,
  }));
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/photos')) return Response.json(list);
    const { photos } = JSON.parse(String(init.body));
    return Response.json(Object.fromEntries(photos.map((id: string) => [id, btoa('jpeg')])));
  });
  vi.stubGlobal('fetch', request);
  await c.refresh();
  await vi.waitFor(() => expect(c.photos.every((ph) => ph.url)).toBe(true));
  expect(request.mock.calls.filter(([url]) => url.endsWith('/previews'))).toHaveLength(2);
  c.ngOnDestroy();
});

it('resends without the previous code and trims a pasted OTP before verification', async () => {
  setup();
  const request = vi.fn().mockResolvedValueOnce(new Response('', { status: 401 }));
  vi.stubGlobal('fetch', request);
  const area = TestBed.createComponent(Area).componentInstance;
  await vi.waitFor(() => expect(area.busy).toBe(false));
  area.email = 'sample@example.test';
  area.sent = true;
  request.mockResolvedValueOnce(Response.json({}));
  await area.login(false);
  expect(JSON.parse(request.mock.calls.at(-1)![1].body)).toEqual({ email: area.email });
  area.code = ' 0123 ';
  request.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json([]));
  await area.login(true);
  expect(JSON.parse(request.mock.calls.at(-2)![1].body).code).toBe('0123');
  expect(area.projects).toEqual([]);
});

it('marks incomplete inquiries as disabled while keeping the missing fields accessible', () => {
  setup();
  const f = TestBed.createComponent(ConfiguratorComponent);
  const c = f.componentInstance;
  c.select('song_only');
  f.detectChanges();
  const button = f.nativeElement.querySelector('button[type="submit"]');
  expect(button.getAttribute('aria-disabled')).toBe('true');
  button.click();
  f.detectChanges();
  expect(f.nativeElement.querySelector('#inquiry-hint')).toBeTruthy();
  Object.assign(c, {
    name: 'Demo',
    email: 'sample@example.test',
    phone: '0501234567',
    flexible: true,
    consent: true,
  });
  f.changeDetectorRef.markForCheck();
  f.detectChanges();
  expect(button.getAttribute('aria-disabled')).toBe('false');
});

it.each([
  ['song_only', 'INVALID', false, ''],
  ['video_existing_song', 'BACKSTAGE', false, ''],
  ['video_new_song', 'קוד לא תקין', true, ''],
  ['premium', 'INVALID', true, ''],
  ['premium', 'backstage', true, 'BACKSTAGE'],
] as const)(
  'submits %s with coupon draft %s (apply: %s)',
  async (product, draft, apply, expected) => {
    setup();
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ reference: '10001', total: 840, created: true }));
    vi.stubGlobal('fetch', fetch);
    const f = TestBed.createComponent(ConfiguratorComponent),
      c = f.componentInstance;
    c.select(product);
    Object.assign(c, {
      name: 'Demo',
      email: 'preview@example.test',
      phone: '0501234567',
      flexible: true,
      consent: true,
    });
    f.detectChanges();
    await f.whenStable();
    const input = f.nativeElement.querySelector('#couponCode');
    input.value = draft;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    f.detectChanges();
    if (apply) f.nativeElement.querySelector('.coupon-row button').click();
    f.detectChanges();
    expect(c.couponError).toBe(apply && !expected);
    const submit = f.nativeElement.querySelector('button[type=submit]');
    expect(submit.getAttribute('aria-disabled')).toBe('false');
    submit.click();
    await vi.waitFor(() => expect(c.result()?.reference).toBe('10001'));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body).coupon).toBe(expected);
  },
);

it('keeps a draft until deletion is explicitly confirmed', async () => {
  setup();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([
        {
          id: 'draft',
          reference: '12345',
          product: 'song_only',
          payment: 'unpaid',
          status: 'inquiry',
        },
      ]),
    )
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', fetch);
  const f = TestBed.createComponent(Area);
  await vi.waitFor(() => expect(f.componentInstance.projects).toHaveLength(1));
  f.detectChanges();
  const dialog = f.nativeElement.querySelector('dialog:has(.destructive)');
  dialog.showModal = vi.fn(() => (dialog.open = true));
  dialog.close = vi.fn(() => (dialog.open = false));
  const trigger = f.nativeElement.querySelector('button.delete');
  trigger.click();
  f.detectChanges();
  expect(dialog.textContent).toContain('12345');
  dialog.querySelector('button').click();
  expect(fetch).toHaveBeenCalledTimes(1);
  trigger.click();
  dialog.querySelector('.destructive').click();
  await vi.waitFor(() => expect(f.componentInstance.projects).toHaveLength(0));
});
it('selects prompts for every occasion and skips lyric questions for an existing song', async () => {
  setup();
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([])));
  const f = TestBed.createComponent(Area),
    c = f.componentInstance;
  await vi.waitFor(() => expect(c.projects).toEqual([]));
  for (const occasion of [
    'wedding',
    'birthday',
    'bar_mitzvah',
    'bat_mitzvah',
    'anniversary',
    'just_because',
    'other',
  ]) {
    for (const product of [
      'song_only',
      'premium',
      'video_new_song',
      'video_existing_song',
    ] as const) {
      const couple = ['anniversary', 'wedding'].includes(occasion);
      const writing = product !== 'video_existing_song';
      c.open({
        occasion,
        product,
        status: 'inquiry',
        data: {
          creator: 'friends',
          personName: 'A',
          partner1Name: 'B',
          partner2Name: 'C',
          rights: true,
          song: 'Title',
        },
      } as Project);
      expect(c.eventId).toBe(occasion);
      expect(c.rules.fields.length).toBe(
        !writing ? 0 : couple ? 5 : occasion === 'just_because' ? 3 : 4,
      );
      expect(c.rules.age).toBe(writing && occasion === 'birthday');
      expect(c.rules.years).toBe(writing && occasion === 'anniversary');
      expect(c.rules.relation).toBe(writing && occasion === 'just_because');
      if (!writing) {
        expect(c.missing).toBe('');
        expect(c.briefAnswers).toBe(false);
        continue;
      }
      expect(c.d.songLanguage).toBe('he');
      Object.assign(c.d, {
        relation: 'a',
        age: '30',
        yearsTogether: '5',
        addressAs: 'female',
        mood: 'mix',
        genres: ['פופ'],
        voice: 'male',
      });
      for (const key of c.rules.fields) {
        expect(c.missing).toContain(c.question(key).short);
        c.d[key] = 'x';
      }
      expect(c.briefAnswers).toBe(true);
      expect(c.missing).toBe('');
      expect(c.storySectionDone).toBe(true);
      expect(c.languages).toEqual(['he', 'en']);
      c.d.songLanguage = undefined;
      expect(c.missing).toContain('שפת השיר');
      c.d.songLanguage = 'en';
      expect(c.missing).toBe('');
      c.d.story = 'x'.repeat(110);
      expect(c.briefAnswers).toBe(false);
      if (occasion === 'birthday') {
        expect(c.question('passions').label).toContain('היא');
        c.d.creator = 'self';
        expect(c.question('passions').label).toContain('את הכי אוהבת');
        c.d.addressAs = 'male';
        expect(c.question('passions').label).toContain('אתה הכי אוהב');
      }
      if (occasion === 'bar_mitzvah') expect(c.question('story').label).toContain('הוא');
      if (occasion === 'bat_mitzvah') expect(c.question('story').label).toContain('היא');
    }
  }
});
it('loads the matching personal-area page for the project experience', async () => {
  setup();
  history.replaceState(null, '', '/clips/projects');
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([])));
  const f = TestBed.createComponent(Area),
    c = f.componentInstance;
  await vi.waitFor(() => expect(c.projects).toEqual([]));
  c.open({
    occasion: 'wedding',
    product: 'song_only',
    experience: 'weddings',
    status: 'inquiry',
    data: {},
  } as Project);
  expect(c.home).toBe('/weddings');
  expect(location.pathname).toBe('/weddings/projects');
  expect(document.documentElement.classList.contains('weddings-theme')).toBe(true);
  expect(document.title).toContain('חתונה');
  c.close();
  expect(c.home).toBe('/clips');
  expect(location.pathname).toBe('/clips/projects');
  expect(document.documentElement.classList.contains('weddings-theme')).toBe(false);
  expect(document.title).toContain('קליפים מוזיקליים');
});

it('backs off for transient upload failures and never retries a permanent rejection', async () => {
  vi.useFakeTimers();
  try {
    const send = vi
      .fn()
      .mockRejectedValueOnce(429)
      .mockRejectedValueOnce(503)
      .mockResolvedValue(undefined);
    const result = retryUpload(send, () => false);
    await vi.runAllTimersAsync();
    await result;
    expect(send).toHaveBeenCalledTimes(3);
    const invalid = vi.fn().mockRejectedValue(415);
    await expect(retryUpload(invalid, () => false)).rejects.toBe(415);
    expect(invalid).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
it('keeps the current editor and draft when signing back in and checks project identity', async () => {
  setup();
  const request = vi.fn().mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', request);
  const fixture = TestBed.createComponent(Area);
  const a = fixture.componentInstance;
  await vi.waitFor(() => expect(a.busy).toBe(false));
  fixture.detectChanges();
  const dialog = fixture.nativeElement.querySelector('[aria-labelledby="resume-heading"]');
  dialog.showModal = vi.fn(() => (dialog.open = true));
  dialog.close = vi.fn(() => (dialog.open = false));
  const original = { id: 'p1', version: 3 } as Project;
  a.current = original;
  a.email = 'sample@example.test';
  a.expire();
  for (const id of ['another', 'p1']) {
    a.sent = true;
    a.code = '0123';
    request.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json([{ id }]));
    await a.reconnect(true);
    expect(a.expired).toBe(id !== 'p1');
    expect(a.current).toBe(original);
  }
  expect(a.projects?.[0]).toBe(original);
  expect(dialog.close).toHaveBeenCalledTimes(1);
});
