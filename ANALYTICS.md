# Analytics and conversion tracking

במסלול החדש רק פנייה שנשמרה מפעילה `generate_lead` ו־Meta Lead. אם התשובה אבדה והניסיון החוזר מחזיר `created=false`, אותו מזהה אירוע אקראי נשלח פעם אחת. סיום החומרים שולח `materials_submitted` ללא המרה נוספת. `configurator_entry` נשלח בכניסה לטופס או בשחזור טיוטה עם `resumed=true`. `inquiry_started` נשלח רק בשינוי הראשון של המשתמש, אחרי `select_product` כשהבחירה היא השינוי הראשון, ולא שוב אחרי רענון. `select_product` מבחין בין `pricing_card` לבין `configurator_card`. שליחה חסומה שולחת `configurator_submit_attempt` ו־`configurator_validation_failed` בלי פרטי שדות. מחיר ההצעה נשלח רק כ־`quoted_price_ils`, בלי `value` או `currency`, כדי שלא ייקרא כהכנסה או כ־ROAS. אירועי תמונות נשענים על אבני דרך במסד, כולל העלאות מקישור משפחתי, ואינם נספרים שוב אחרי מחיקה. פרויקטים שקדמו למיגרציה 007 מסומנים `photo_legacy` ואינם שולחים אירועי עבר. `page_name` לאזור האישי הוא `clips_projects` או `weddings_projects`. האיסוף הציבורי `/collect` אינו מפעיל מדידה, גם בניווט פנימי. אין להעביר מספר פנייה, מזהה פרויקט, מזהה הודעה, קישורים פרטיים או פרטי טפסים לספקים. תיאור האשף הישן להלן הוא היסטורי.

YERUSHALMI.AI records usage with Google Analytics 4 and the Meta Pixel. The site has no checkout. A submitted project request is a lead, and the price sent with it is a quote in ILS, not money collected.

Production properties:

- GA4 measurement ID: `G-19MVZL1CLB`
- Meta Pixel ID: `1130418496478855`
- Site: `https://yerushalmi.ai`
- Primary routes: `/clips` and `/weddings`

Local development does not send hits. `environment.development.ts` sets `analytics.enabled` to `false`. The production environment enables tracking, and both providers stay off until the visitor makes a choice.

## Architecture

All provider calls go through `AnalyticsService` (`client/src/app/core/analytics/`). Components never call `gtag` or `fbq`.

- GA4 is loaded once, with `send_page_view: false`.
- The Meta pixel is loaded once, without Automatic Advanced Matching, with `autoConfig` off and `disablePushState` on. The snippet does not send an automatic PageView.
- Google consent mode keeps `ad_user_data` and `ad_personalization` denied. Analytics and ad storage follow the visitor's choice.
- A blocked script marks that provider as unavailable and does not throw.
- Event names, parameters, and the GA4/Meta split live in `analytics-catalog.ts`.
- Parameters are allow-listed by shape. Emails, phone numbers, and personal field names are dropped.
- Page context comes from the Angular router: `page_path`, `page_location`, `page_name`, `page_section`, and `locale`. Shared components do not infer the page from a video, product, or configurator mode.
- Asynchronous work keeps a page snapshot taken when the action starts. Inquiry upload and contact submit use that snapshot.
- The same event id is sent once. `generate_lead` and `contact_request` use a random id kept for retries of the same submission. Inquiry numbers and message ids are not sent.
- Page views use `NavigationEnd`, including the first load, later navigations, redirects (the destination only), and back/forward. The same navigation id is ignored.

`LocaleService` no longer writes the clips title onto every route. `PageTitleService` is the Angular `TitleStrategy`, so a localized title for `/clips`, `/weddings`, both terms routes, and both privacy routes is not overwritten by the static route title.

## Activation and privacy

Policies are independent for analytics and marketing:

- `notice-only` — the provider may load immediately. The notice has one button, "הבנתי" / "Got it". Pressing it only hides the notice. It is not consent.
- `consent-required` — the provider stays off until Accept all, or until preferences grant that provider. Saving preferences with a category unchecked turns that category off, including when both are unchecked. Closing the notice without a choice does not grant anything.

Production defaults are `consent-required` for both. Change `analyticsPolicy` and `marketingPolicy` in `client/src/environments/environment.ts` only after notice-only operation is confirmed as lawful for the relevant visitors and purposes.

The notice links to the privacy policy for the current site (`/clips/privacy` or `/weddings/privacy`). The footer link "הגדרות עוגיות" / "Cookie settings" opens the main cookie notice. Back from preference management closes that panel without saving and returns to the main cookie notice.

Campaign values are kept in memory from the first URL. They are written to `sessionStorage` only after the matching provider is allowed. `gclid`, `fbclid`, `wbraid`, and `gbraid` are stored and attached to a lead only when marketing measurement is allowed. Internal `utm_source` / `utm_medium` values are ignored and do not replace an earlier external campaign. The first external campaign wins.

The inquiry and contact payloads may include an optional `attribution` object. There is no separate analytics database and no migration: inquiries and contact messages are delivered by email, which is the existing admin view. Old clients that omit `attribution` still validate. The object is strict, so a story, coupon code, or email stuffed into it is rejected.

What is always safe to put on the lead record: the page of the form and the locale. Landing page and UTM fields require analytics to be allowed. Click identifiers require marketing to be allowed.

Names, phones, emails, stories, file names, and coupon codes are not sent to GA4 or Meta.

## Event catalog

`page_section` is the part of the page the action belongs to. `locale` is `he` or `en`. `page_path` and `page_location` are added on every event. `page_location` is the origin plus the path. The first GA4 page view may also include the external UTM query and `gclid`. `fbclid` is not copied into GA4 URLs.

| Event | Trigger | Parameters | GA4 | Meta | Conversion |
| --- | --- | --- | --- | --- | --- |
| `page_view` | One `NavigationEnd`, destination URL only | `page_path`, `page_location`, `page_name`, `page_section`, `locale` | `page_view` | `PageView` | No |
| `generate_lead` | Inquiry API success for a new save, including a retry that returns `created=false` after a lost response. Not on click, validation failure, a later duplicate submit, or a restored success screen | `experience`, `product_id`, `quoted_price_ils` (server quote in ILS, not revenue), `has_video`, `coupon_applied`, random `event_id`. No `value` or `currency` | `generate_lead` | `Lead` | Primary |
| `contact_request` | `ContactSectionComponent.submit()` after the contact API succeeds | random `event_id`, `page_section=contact` | `contact_request` | `Contact` | Secondary |
| `select_product` | Click on a pricing card or a configurator product card. Not when a draft is restored | `product_id`, `entry` (`pricing_card` or `configurator_card`), `list_price_ils` from `MAIN_PRODUCT_INTRO_PRICES` | `select_product` | custom `SelectProduct` | No |
| `whatsapp_click` | Click on a `wa.me` link | `placement`: `footer`, `contact_section`, or `inquiry_success` | `whatsapp_click` | custom `WhatsAppClick` | No |
| `configurator_entry` | First focus in the inquiry form, or a restored draft | `resumed`, `experience`, `product_id` | yes | custom `ConfiguratorEntry` for an intentional entry only. A restored draft stays in GA4 | No |
| `inquiry_started` | First user change in the inquiry form, including the first package choice or a field edit before a package is chosen. `select_product` is sent first when the choice is that change. Not on focus alone, package changes, or draft restore | `experience`, `product_id` when a package is already chosen | yes | no | No |
| `configurator_step_view` | The visible step or screen changes, including the restored step once | `step_id`, `screen_field`, `step_index`, `experience`, `product_id` | yes | no | No |
| `configurator_step_complete` | Forward move after validation | same step fields, for the screen that was left | yes | no | No |
| `configurator_step_back` | Back button or progress jump to an earlier step | `from_step`, `from_screen`, `to_step`, `to_screen` | yes | no | No |
| `configurator_validation_failed` | Next or submit blocked by validation. Repeats inside 400ms count once | current `step_id`, `screen_field` | yes | no | No |
| `configurator_submit_attempt` | `submit()` starts | `experience`, `product_id`, page snapshot | yes | no | No |
| `lead_submit_failed` | Upload or inquiry API throws | `phase`: `uploading` or `sending`, `product_id`, `experience`. No raw error text | yes | no | No |
| `coupon_result` | Apply succeeds or fails, or a coupon is removed | `result`: `applied`, `invalid`, or `removed`. `percent` only when applied. No code | yes | no | No |
| `files_added` | Accepted images, or videos that pass the duration check | `added_count`, `image_count`, `video_count`, `product_id`, `experience`. No file names | yes | no | No |
| `email_intent` | Touch: the mailto click. Desktop: Gmail, mail app, or copy inside the compose dialog | `placement`: `footer`, `contact_section`, or `terms`. `method`: `gmail`, `mailto`, or `copy` | yes | no | No |
| `video_open` | A portfolio or wedding-demo card opens the modal. One click, including when the Hebrew gallery renders the card three times. The autoplaying hero background is not tracked | `content_id`, `youtube_id`, `section` (`gallery`, `reactions`, `weddings_demo`), `kind` | yes | custom `VideoOpen` with `content_id` and `page_path` | No |
| `video_start` | YouTube player state becomes playing | `content_id`, `youtube_id`, `section`, `kind` | yes | no | No |
| `video_progress` | Watched time, not the seek position, crosses 25, 50, or 75 percent | `progress_percent` | yes | no | No |
| `video_complete` | Watched time reaches about 90 percent, or playback ends after at least 75 percent was watched | `content_id`, `youtube_id`, `section` | yes | no | No |
| `example_summary_open` | The Babylicious request-summary dialog opens | `content_id=babylicious`, `section` | yes | no | No |
| `audio_start` / `audio_progress` / `audio_complete` | HTML audio for portfolio song `dor-34`. Same watched-time rules. Not sent for players without a content id | `content_id`, and `progress_percent` for progress | yes | no | No |
| `style_preview_start` / `style_preview_complete` | A genre or voice preview file actually starts, and when that file ends. Surprise and Other have no file | `preview_type` (`style` or `voice`), `preview_id` | yes | no | No |
| `hero_cta` | Hero primary button, or the secondary examples button. Not the scroll indicator | `cta`: `configurator` or `examples` | yes | no | No |
| `section_view` | At least half of pricing or the examples section is visible, once per page | `section_name`: `pricing` or `portfolio` | yes | no | No |
| `cross_page` | Hero cross-link, or the wedding handoff link on `/clips` | `destination`, `placement`: `hero` or `occasion_block` | yes | no | No |
| `wedding_occasion_blocked` | On `/clips`, the occasion select changes to wedding | `page_section=configurator` | yes | no | No |
| `locale_change` | Header language control | `control=locale`, `from`, `to` | yes | no | No |
| `currency_change` | Header display-currency control | `control=currency`, `from`, `to`. Display USD is never sent as `value` | yes | no | No |
| `nav_click` | Header or mobile section link. The brand control that scrolls to the top is not included | `section_id`, `surface`: `header` or `mobile` | yes | no | No |
| `scroll_depth` | Document scroll crosses 25, 50, 75, or 90 percent, once per page | `progress_percent` | yes | no | No |

Meta receives page views plus `Lead`, `Contact`, `SelectProduct`, `WhatsAppClick`, `VideoOpen`, and `ConfiguratorEntry`. `VideoOpen` and `ConfiguratorEntry` are custom events, not Lead or Purchase. A restored configurator draft does not send `ConfiguratorEntry`. The rest stay in GA4. WhatsApp and email are intent, not confirmed requests. There is no `purchase`, `AddToCart`, `begin_checkout`, or `InitiateCheckout`.

Configurator `step_id` values are the stable ids `product`, `details`, `song`, `video`, `extras`, `upload`, `summary`, and `contact`. `screen_field` is the flow field (`occasion`, `howMet`, `styles`, and so on). A file-picker screen with no field id is `files`. Wedding and clips story screens differ. `/weddings` does not include `extras`. `song_only` does not include `video` or `upload`. Choosing wedding on `/clips` cannot continue. A restored draft emits `configurator_entry` with `resumed=true` and one step view. It does not emit `select_product` again. There is no unload abandonment event.

The clips hero video autoplays, mutes, loops, and hides controls. It is not tracked. Caption suppression on real portfolio playback is unchanged.

The add-on step is not mounted and is not tracked.

## Files

Client:

- `src/environments/environment.ts` and `environment.development.ts`
- `src/app/core/analytics/` — catalog, consent, controller, transport, service, page titles, scroll, cookie notice
- `src/app/core/i18n/locale.service.ts` and `messages.ts`
- `src/app/app.ts` and `app.html`
- Configurator store, flow, product step, upload step, project-details step, contact step, configurator component
- Pricing sections, heroes, header, footer, contact section, portfolio, wedding demo, video modal, audio player, style preview, email compose
- `src/app/features/terms/terms.content.ts`
- `src/index.html` JSON-LD prices, now `190`, `1190`, and `1390` to match `MAIN_PRODUCT_INTRO_PRICES`

Server:

- `src/schemas/attribution.schema.ts`, `inquiry.schema.ts`, `contact.schema.ts`
- `src/services/email-template.ts` and `contact-email-template.ts` — "מקור ההגעה" in the admin email

No Conversions API. No second database.

## Internal owner report

Staff can open `GET /api/production/journey-report` on the staff host after Cloudflare Access. The same aggregates can be queried without customer fields:

```sql
select
  product,
  experience,
  coalesce(nullif(attribution->>'utmSource',''), nullif(attribution->>'landingPath',''), 'unavailable') as source,
  count(*) as inquiries,
  count(*) filter (where materials_submitted_at is not null) as submitted,
  percentile_cont(0.5) within group (
    order by extract(epoch from (materials_submitted_at - created_at))/3600
  ) filter (where materials_submitted_at is not null) as median_hours_to_submit
from journey.projects
where created_at >= now() - interval '30 days'
group by 1,2,3;
```

The denominator is unique projects created in the chosen period. Source is missing when the visitor did not allow the matching measurement. GA4 and Meta can differ because of consent, blockers, devices, and lost browser responses. `quoted_price_ils` remains a quote, not revenue.

## GA4 admin

1. Admin → Data streams → Web → the stream for `https://yerushalmi.ai`. Confirm the measurement ID is `G-19MVZL1CLB`.
2. Enhanced measurement: turn off page views, because the site sends them from the router. Leave scrolls off too; the site sends its own milestones. Form interactions and outbound clicks can stay off so GA4 does not double-count the custom events.
3. Mark `generate_lead` as the key event. Leave `contact_request` unmarked so inquiry totals are not mixed with contacts. Do not mark `purchase`.
4. Do not create a Google Ads purchase conversion from this property.
5. Reporting identity can stay blended. Do not enable Google signals for ads personalization; the site denies ad personalization.
6. DebugView: install the GA Debugger extension, or open the site with the consent banner and accept analytics. Events appear under Admin → DebugView while the debug extension is on. Production consent mode still applies: nothing arrives before Accept.

Separate `/weddings` and `/clips` reports: Explorations → Free form. Dimension `Page path` or the event parameter `page_path`. Filter `page_path` exactly `/weddings` or `/clips`. Do not use page title alone; titles are localized, but path is the stable split. Terms live at `/clips/terms` and `/weddings/terms`.

Lead-first reports in Explore, saved separately from the historical `Lead-first funnel`:

1. Acquisition for all packages: `page_view` on the landing page, `configurator_entry`, `inquiry_started`, `generate_lead`. Analyze `select_product` separately, including `entry`.
2. Clips only: `generate_lead`, `area_accessed`, `photo_collection_started`, `photo_collection_completed`, `materials_submitted`. Also show submission even when photo steps were not observed in the browser.
3. Song only: `generate_lead`, `area_accessed`, `materials_submitted`, without requiring photos.

Allow intermediate steps and later return. Break down package on an event that actually carries `product_id`. Do not filter out `area_accessed` or views that lack a package. Compare with the internal per-project report. `quoted_price_ils` is a quote metric, not revenue. Do not mark `purchase`.

The older configurator funnel below describes the previous wizard and is historical. Steps, in order: `configurator_entry`, `configurator_step_view` where `step_id` is `details`, then `song`, then `contact`, then `generate_lead`.

### GA4 account state on 2 Jan 2027

Property `YERUSHALMI.AI – Website`, stream `YERUSHALMI.AI – Production`, URL `https://yerushalmi.ai`, measurement ID `G-19MVZL1CLB`. Google signals and user-provided data collection stay off. Google Ads has no links. Connected site tags: 0. Create-event and modify-event rules: none.

Enhanced measurement remains on, with page views left on because GA4 does not allow turning that collection off. History-based page changes, scrolls, outbound clicks, site search, form interactions, and video engagement are off. File downloads stay on.

Key events after the 2 Jan save: `generate_lead` is marked. `contact_request` is unmarked so inquiry totals use `generate_lead` only. `purchase` remains a default GA4 key event and cannot be unmarked; the site does not send `purchase`. Unused recommended lead-lifecycle events `close_convert_lead` and `qualify_lead` stay marked and have no stream data.

Custom definitions, all event-scoped: dimensions `product_id`, `experience`, `page_name`, and `entry`; metric `quoted_price_ils` named Quoted price ILS, standard unit, not revenue. `entry` was created on 2 Jan 2027. The older dimensions were created on 30 Dec 2026.

The live production bundle on 2 Jan 2027 still does not send GA4 `product_id` or `quoted_price_ils`. Historical `generate_lead` rows therefore have no attached parameter data, and Product ID is `(not set)` even on `generate_lead`. That is a missing live parameter, not a 48-hour processing delay. The new client sends those parameters. Recheck DebugView and reports after deploy. Do not filter clips or song funnels by Product ID until the dimension has values.

Saved exploration `Lead journeys` uses a rolling Last 28 days range and is shared read-only with property users:
- Acquisition all packages: `page_view` → `configurator_entry` → `inquiry_started` → `generate_lead`, open funnel, Product ID breakdown.
- Clips journey: `generate_lead` → `area_accessed` → `photo_collection_started` → `photo_collection_completed` → `materials_submitted`, open funnel, later return allowed.
- Clips submission: `generate_lead` → `area_accessed` → `materials_submitted`, without requiring photo steps.
- Song journey: `generate_lead` → `area_accessed` → `materials_submitted`, without photos.
- Select product: free-form table filtered to `select_product`.

The historical `Lead-first funnel` from 31 Dec 2026 was left intact. Direct links:
- Lead journeys: `https://analytics.google.com/analytics/web/?authuser=1#/analysis/a420406618p569614443/edit/SZOdr0nXS5yods1QCGE-fg`
- Lead-first funnel: `https://analytics.google.com/analytics/web/?authuser=1#/analysis/a420406618p569614443/edit/m0ve_02CTQePqXXaerBbNw`
- Events: `https://analytics.google.com/analytics/web/?authuser=1#/a420406618p569614443/reports/explorer?params=_u..nav%3Dmaui&ruid=top-events,business-objectives,examine-user-behavior&collectionId=business-objectives&r=top-events`
- DebugView: `https://analytics.google.com/analytics/web/?authuser=1#/a420406618p569614443/admin/debugview/overview`

Session source/medium is available and differs from first-user medium. Last 28 days key events were attributed mainly to `(direct)/(none)` at session level, while first-user medium attributed them to `(none)`.

DebugView: `?debug_mode=true` on the previous live site did not enable debug collection. The client sets sessionStorage `yerushalmi.ga_debug=1` when the landing URL has `debug_mode=true`, without putting the query into `page_location`. Config-level `debug_mode` alone did not put site events into DebugView. After deploy, each GA4 event also sends event-level `debug_mode` while that session flag is set. Confirm `generate_lead` and `quoted_price_ils` in DebugView after that client is live. Standard Events reports can lag DebugView and the browser network panel.

### Meta account state on 2 Jan 2027

Dataset `YERUSHALMI.AI – Website`, Pixel ID `1130418496478855`, owner Yerushalmi.AI. Website `yerushalmi.ai`. Last 28 days: PageView 238, SelectProduct 39, ConfiguratorEntry 21, VideoOpen 12, Lead 8, WhatsAppClick 1. Contact was not in that event list. Diagnostics: no active errors. Custom conversions: none. Automatic Advanced Matching off. Automatic events off. Core setup off. Automatically include more detailed page and product info off. Conversions API is not connected. WhatsAppClick showed no event parameters. Lead, Contact, consent, and duplicate checks in Test Events remain a post-deploy verification.

## Meta admin

1. Events Manager → pixel `1130418496478855`. Confirm it is the pixel on `yerushalmi.ai`.
2. Settings: Automatic Advanced Matching off. The site also initializes the pixel with no user data.
3. Automatic events / Event Setup Tool should stay unused. `autoConfig` is off in code.
4. Aggregated Event Measurement: prioritize `Lead`. Do not prioritize `Purchase`.
5. Create a Lead custom conversion or use the standard Lead event for campaigns. Keep Contact as a separate optimization event if the short form is advertised on its own. Do not optimize on `WhatsAppClick` or `SelectProduct` unless that is an explicit test; they are not confirmed requests.
6. Test Events: Events Manager → Test Events → open the site, accept marketing cookies, and read the browser pixel helper. Test events require the marketing choice to be granted. No server events will appear, because Conversions API is not installed.

## Debug checklist

1. Use a production build, or temporarily set `analytics.enabled` to `true` in development and point the IDs at a test property. Do not leave production IDs enabled on a developer machine.
2. Before a choice, the network panel should show neither `gtag/js` nor `fbevents.js`.
3. Accept analytics only. GA4 events appear. The pixel script does not.
4. Accept marketing. `PageView`, and later `Lead` / `Contact` / `SelectProduct` / `WhatsAppClick` / `VideoOpen` / `ConfiguratorEntry`, appear. Other events do not.
5. Open Cookie settings, then preference management, and save with the categories unchecked. Later clicks do not send.
6. Submit a test inquiry. `generate_lead` sends `quoted_price_ils` equal to the server total in ILS, with no `value` or `currency`. The admin email shows the page, and campaign fields only if that measurement was allowed.
7. Open Babylicious on `/clips` and on `/weddings`. `video_open` uses the same `content_id` and a different `page_path`.
8. Seek forward inside a clip. Quartile events do not jump to the seek target.

## Differences from the original plan

- The single `configurator_step` event is now entry, view, complete, back, validation failure, and submit attempt, so conditional screens can be reported without using translated labels.
- Portfolio playback, audio, style previews, scroll depth, section visibility, and the example-summary dialog are implemented. The plan had listed several of these as not measurable with the old player code.
- `page_view` is also sent to Meta as `PageView`, because automatic PageView is disabled and the pixel would otherwise have no page hit.
- `audio_play` and `style_preview_play` are start/progress/complete events.
- JSON-LD prices now match the live catalog: 190, 1190, and 1390 ILS. Quote `value` still comes from the server breakdown, not from JSON-LD or from the USD display.
- Lead attribution is stored on the email, not in a new database. Click identifiers are included only after marketing consent.

## Limits

- No payment or revenue.
- A WhatsApp or email click is not proof the message was sent.
- The hero video is excluded on purpose.
- English `/clips` does not render the reaction grid or the example song.
- Add-ons cannot be selected.
- YouTube progress depends on the iframe postMessage API. If that message is blocked, open and modal lifetime are still tracked, but quartiles are not invented.
- If the visitor consents only after client-side navigation, the original `fbclid` may no longer be on the URL. It is still attached to the lead email when marketing consent is granted in that same visit, because it was held in memory. It is not written to storage before consent.
- There is no abandonment event on tab close.
- Conversions API is not installed, so Meta deduplication is browser-only via `eventID`.

## Verification

Recorded with this implementation:

- Client unit tests: `npx ng test --watch=false` — 2 files, 12 tests, all passed.
- Server unit tests: `npm test` — 6 files, 48 tests, all passed.
- Server `tsc --noEmit` — passed.
- Client production build: `npx ng build --configuration production` — passed. Existing budget warnings remain (initial bundle above 500 kB, configurator stylesheet above 14 kB, `heic2any` CommonJS). They are not caused by this work's logic, though the main bundle is larger because of the tracking code.

Not deployed.
