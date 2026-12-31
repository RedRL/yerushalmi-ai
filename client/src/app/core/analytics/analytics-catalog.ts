/**
 * Provider mapping for every event the site can send.
 * GA4 carries the behavioral detail. Meta receives only page views and the
 * advertising signals listed here — never Purchase, AddToCart, or checkout.
 */

export type AnalyticsEventName =
  | 'inquiry_started'
  | 'duration_selected'
  | 'area_accessed'
  | 'project_opened'
  | 'login_code_requested'
  | 'photo_upload_result'
  | 'photo_collection_started'
  | 'photo_collection_completed'
  | 'link_generated'
  | 'materials_submitted'
  | 'page_view'
  | 'generate_lead'
  | 'contact_request'
  | 'select_product'
  | 'whatsapp_click'
  | 'configurator_entry'
  | 'configurator_step_view'
  | 'configurator_step_complete'
  | 'configurator_step_back'
  | 'configurator_validation_failed'
  | 'configurator_submit_attempt'
  | 'lead_submit_failed'
  | 'coupon_result'
  | 'files_added'
  | 'email_intent'
  | 'video_open'
  | 'video_start'
  | 'video_progress'
  | 'video_complete'
  | 'example_summary_open'
  | 'audio_start'
  | 'audio_progress'
  | 'audio_complete'
  | 'style_preview_start'
  | 'style_preview_complete'
  | 'hero_cta'
  | 'section_view'
  | 'cross_page'
  | 'wedding_occasion_blocked'
  | 'locale_change'
  | 'currency_change'
  | 'nav_click'
  | 'scroll_depth';

export type MetaEventKind = 'standard' | 'custom';

export interface AnalyticsEventSpec {
  readonly ga4: boolean;
  readonly meta: { readonly name: string; readonly kind: MetaEventKind } | null;
  /** Primary or secondary business conversion. Quotes are not purchases. */
  readonly conversion: 'primary' | 'secondary' | 'no';
}

export const ANALYTICS_CATALOG: Record<AnalyticsEventName, AnalyticsEventSpec> = {
  inquiry_started: { ga4:true, meta:null, conversion:'no' },
  duration_selected: { ga4:true, meta:null, conversion:'no' },
  area_accessed: { ga4:true, meta:null, conversion:'no' },
  project_opened: { ga4:true, meta:null, conversion:'no' },
  login_code_requested: { ga4:true, meta:null, conversion:'no' },
  photo_upload_result: { ga4:true, meta:null, conversion:'no' },
  photo_collection_started: { ga4:true, meta:null, conversion:'no' },
  photo_collection_completed: { ga4:true, meta:null, conversion:'no' },
  link_generated: { ga4:true, meta:null, conversion:'no' },
  materials_submitted: { ga4:true, meta:null, conversion:'no' },
  page_view: {
    ga4: true,
    meta: { name: 'PageView', kind: 'standard' },
    conversion: 'no',
  },
  generate_lead: {
    ga4: true,
    meta: { name: 'Lead', kind: 'standard' },
    conversion: 'primary',
  },
  contact_request: {
    ga4: true,
    meta: { name: 'Contact', kind: 'standard' },
    conversion: 'secondary',
  },
  select_product: {
    ga4: true,
    meta: { name: 'SelectProduct', kind: 'custom' },
    conversion: 'no',
  },
  whatsapp_click: {
    ga4: true,
    meta: { name: 'WhatsAppClick', kind: 'custom' },
    conversion: 'no',
  },
  configurator_entry: {
    ga4: true,
    meta: { name: 'ConfiguratorEntry', kind: 'custom' },
    conversion: 'no',
  },
  configurator_step_view: { ga4: true, meta: null, conversion: 'no' },
  configurator_step_complete: { ga4: true, meta: null, conversion: 'no' },
  configurator_step_back: { ga4: true, meta: null, conversion: 'no' },
  configurator_validation_failed: { ga4: true, meta: null, conversion: 'no' },
  configurator_submit_attempt: { ga4: true, meta: null, conversion: 'no' },
  lead_submit_failed: { ga4: true, meta: null, conversion: 'no' },
  coupon_result: { ga4: true, meta: null, conversion: 'no' },
  files_added: { ga4: true, meta: null, conversion: 'no' },
  email_intent: { ga4: true, meta: null, conversion: 'no' },
  video_open: {
    ga4: true,
    meta: { name: 'VideoOpen', kind: 'custom' },
    conversion: 'no',
  },
  video_start: { ga4: true, meta: null, conversion: 'no' },
  video_progress: { ga4: true, meta: null, conversion: 'no' },
  video_complete: { ga4: true, meta: null, conversion: 'no' },
  example_summary_open: { ga4: true, meta: null, conversion: 'no' },
  audio_start: { ga4: true, meta: null, conversion: 'no' },
  audio_progress: { ga4: true, meta: null, conversion: 'no' },
  audio_complete: { ga4: true, meta: null, conversion: 'no' },
  style_preview_start: { ga4: true, meta: null, conversion: 'no' },
  style_preview_complete: { ga4: true, meta: null, conversion: 'no' },
  hero_cta: { ga4: true, meta: null, conversion: 'no' },
  section_view: { ga4: true, meta: null, conversion: 'no' },
  cross_page: { ga4: true, meta: null, conversion: 'no' },
  wedding_occasion_blocked: { ga4: true, meta: null, conversion: 'no' },
  locale_change: { ga4: true, meta: null, conversion: 'no' },
  currency_change: { ga4: true, meta: null, conversion: 'no' },
  nav_click: { ga4: true, meta: null, conversion: 'no' },
  scroll_depth: { ga4: true, meta: null, conversion: 'no' },
};

/** Events that must never be emitted. Checkout does not exist on this site. */
export const FORBIDDEN_EVENT_NAMES = [
  'purchase',
  'add_to_cart',
  'AddToCart',
  'begin_checkout',
  'InitiateCheckout',
  'AddPaymentInfo',
] as const;
