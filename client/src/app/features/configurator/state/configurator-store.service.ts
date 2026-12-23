import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { firstValueFrom, merge } from 'rxjs';

import { AnalyticsService } from '../../../core/analytics/analytics.service';
import type { PageSnapshot } from '../../../core/analytics/analytics-controller';
import { InquiryApiService } from '../../../core/services/inquiry-api.service';
import { UploadApiService } from '../../../core/services/upload-api.service';
import { PricingCalculatorService, type PriceTotals } from '../../../core/services/pricing-calculator.service';
import { ADDON_OPTIONS, ALWAYS_INCLUDED_VIDEO_ADDONS, DEFAULT_SUBTITLES_COLOR, DEFAULT_SUBTITLES_HIGHLIGHT_COLOR, DEFAULT_VIDEO_SOURCE, DEFAULT_LENGTH_ID, DEFAULT_VIDEO_FORMAT, normalizeHexColor, normalizeLengthId, normalizeSongLengthId, normalizeVideoFormatId, getSongLengthOptions, VIDEO_LENGTH_OPTIONS, findAddon, isSelectableAddon, PRODUCT_INCLUDES_VIDEO, SURPRISE_SONG_STYLE, isVocalistId } from '../../../core/config/pricing.config';
import { getMinimumImageCountForVideoLength, getRecommendedMaxImageCountForVideoLength, getMaximumImageCountForVideoLength, getMaximumVideoCountForVideoLength } from '../../../core/config/upload-requirements.config';
import type { AddonId, MainProductId, PriceBreakdown, PricingSelection, SongLengthId, VideoFormatId, VideoLengthId, VocalistId } from '../../../shared/models/pricing.model';
import type { UploadedFileReference } from '../../../shared/models/upload.model';
import type { InquiryPayload } from '../../../shared/models/inquiry.model';
import { generateClientId } from '../../../shared/utils/id-generator.util';
import { holdWindowScroll } from '../../../shared/utils/hold-scroll.util';
import {
  buildInquiryFolderId,
  extractInquiryFolderId,
  inquiryFolderMatchesName,
  isLegacyInquiryFolderId,
} from '../../../shared/utils/inquiry-folder.util';
import { generateInquiryReferenceId } from '../../../shared/utils/inquiry-reference.util';
import { deleteUploadFile, getUploadFile } from '../../../shared/utils/upload-file-store.util';
import { compressImageForUpload } from '../../../shared/utils/compress-image.util';
import { toHebrewUserError } from '../../../shared/utils/network-error.util';
import { isIsoDateBeforeToday, parseHeIlDateToIso } from '../../../shared/utils/he-date.util';
import {
  couponDiscountPercent,
  normalizeCouponCode,
  resolveCoupon,
} from '../../../core/config/coupon.config';
import { FIELD_LIMITS } from '../../../core/config/field-limits.config';
import { LocaleService } from '../../../core/i18n/locale.service';
import { UI_MESSAGES, type UiMessageKey } from '../../../core/i18n/messages';
import {
  isOccasionId,
  migrateLegacyOccasion,
  occasionCopyFor,
  resolveOccasionDisplayLabel,
  resolveOccasionLabel,
  resolveOccasionVoice,
  type OccasionId,
} from '../../../core/config/occasion.config';
import { CONFIGURATOR_STEPS, type ConfiguratorStepId } from '../configurator.model';
import {
  CONFIGURATOR_EXPERIENCE_MODE,
  type ExperienceMode,
} from '../experience/experience-mode';
import { isConfiguratorStepVisible, screenFieldId, screensForStep } from './configurator-flow';
import {
  clearConfiguratorState,
  loadConfiguratorState,
  saveConfiguratorState,
  type PersistedConfiguratorState,
  type ProductPricingSnapshot,
} from './configurator-persistence.util';
import {
  composeWeddingCoupleName,
  isWeddingDetailsComplete,
  mapWeddingFormToProjectDetails,
  type WeddingMustInclude,
  type WeddingPreparer,
  type WeddingVibe,
} from './wedding-details.util';
import {
  addUploadToOrder,
  moveOrderedUpload,
  removeUploadFromOrder,
  renumberOrderedUploads,
  setUploadNote,
} from './upload-organize.util';

/** Error whose message is already localized for the customer and safe to show as-is. */
class UserFacingError extends Error {}

function splitToList(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseSongStyles(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinSongStyles(styles: string[]): string {
  return styles.join(', ');
}

function normalizeExistingSongLink(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(www\.|youtu\.be\/|youtube\.com\/|open\.spotify\.com\/)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function isValidExistingSongLink(value: string): boolean {
  const normalized = normalizeExistingSongLink(value);
  try {
    const parsed = new URL(normalized);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return /^https?:\/\/\S+/i.test(normalized);
  }
}

function undefinedIfEmpty(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveSongLength(length: string | null | undefined, mainProduct: MainProductId | null): SongLengthId {
  const options = getSongLengthOptions(mainProduct);
  const fallback = (options[0]?.id as SongLengthId | undefined) ?? DEFAULT_LENGTH_ID;
  const normalized = normalizeSongLengthId(length) || fallback;
  return options.some((option) => option.id === normalized) ? normalized : fallback;
}

function resolveVideoLength(length: string | null | undefined): VideoLengthId {
  const normalized = normalizeLengthId(length) || DEFAULT_LENGTH_ID;
  return VIDEO_LENGTH_OPTIONS.some((option) => option.id === normalized)
    ? normalized
    : DEFAULT_LENGTH_ID;
}

function filterAddonsForProduct(addons: AddonId[], product: MainProductId): AddonId[] {
  const includesVideo = PRODUCT_INCLUDES_VIDEO[product];
  const filtered = addons.filter((id) => {
    const addon = findAddon(id);
    if (!addon) return false;
    if (addon.videoOnly && !includesVideo) return false;
    return true;
  });
  if (!includesVideo) {
    return filtered.filter((id) => !ALWAYS_INCLUDED_VIDEO_ADDONS.includes(id));
  }
  return Array.from(new Set([...filtered, ...ALWAYS_INCLUDED_VIDEO_ADDONS]));
}

export interface SubmitResult {
  inquiryId: string;
  priceBreakdown: PriceBreakdown;
}

export type SubmitPhase = 'uploading' | 'sending';

@Injectable()
export class ConfiguratorStoreService {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pricingCalculator = inject(PricingCalculatorService);
  private readonly i18n = inject(LocaleService);
  private readonly inquiryApi = inject(InquiryApiService);
  private readonly uploadApi = inject(UploadApiService);
  private readonly analytics = inject(AnalyticsService);
  private readonly experienceModeValue =
    inject(CONFIGURATOR_EXPERIENCE_MODE, { optional: true }) ?? ('clips' as ExperienceMode);

  /** Bumped on every reactive-form change so validation computeds stay in sync. */
  private readonly formRevision = signal(0);

  readonly experienceMode = signal<ExperienceMode>(this.experienceModeValue);
  readonly isWeddingsMode = computed(() => this.experienceMode() === 'weddings');

  /** Who is filling the wedding form — drives אתם/הם copy. */
  readonly weddingPreparer = computed(() => {
    this.formRevision();
    return this.weddingForm.controls.whoPrepares.value;
  });

  readonly steps = CONFIGURATOR_STEPS;

  readonly currentStepIndex = signal(0);
  readonly mainProduct = signal<MainProductId | null>(null);
  readonly addons = signal<AddonId[]>([]);
  readonly productPricingByProduct = signal<Partial<Record<MainProductId, ProductPricingSnapshot>>>({});
  readonly uploadedFiles = signal<UploadedFileReference[]>([]);
  readonly inquiryFolderId = signal('');
  readonly inquiryReferenceId = signal('');

  readonly isSubmitting = signal(false);
  readonly submitPhase = signal<SubmitPhase | null>(null);
  readonly submitUploadProgress = signal<{ completed: number; total: number } | null>(null);
  readonly submitError = signal<string | null>(null);
  readonly submitResult = signal<SubmitResult | null>(null);
  /** Set only after a successful click on the coupon button. Typing does not apply a discount. */
  readonly appliedCouponCode = signal<string | null>(null);
  readonly couponApplyError = signal(false);
  private configuratorEntered = false;
  private lastStepViewKey = '';
  private lastValidationAt = 0;
  private submitPage: PageSnapshot | null = null;

  readonly addonOptions = ADDON_OPTIONS;

  readonly songForm = this.fb.group({
    style: this.fb.control(''),
    customStyle: this.fb.control('', Validators.maxLength(FIELD_LIMITS.customStyle)),
    vocalist: this.fb.control<VocalistId | ''>(''),
    mood: this.fb.control('', Validators.maxLength(FIELD_LIMITS.mood)),
    length: this.fb.control<SongLengthId | ''>(DEFAULT_LENGTH_ID, Validators.required),
    namesToInclude: this.fb.control('', Validators.maxLength(FIELD_LIMITS.namesToInclude)),
    importantWords: this.fb.control('', Validators.maxLength(FIELD_LIMITS.importantWords)),
    excludedTopics: this.fb.control('', Validators.maxLength(FIELD_LIMITS.excludedTopics)),
    additionalNotes: this.fb.control('', Validators.maxLength(FIELD_LIMITS.songAdditionalNotes)),
    existingSongName: this.fb.control('', Validators.maxLength(FIELD_LIMITS.existingSongName)),
    existingSongLink: this.fb.control('', [
      Validators.maxLength(FIELD_LIMITS.existingSongLink),
      Validators.pattern(/^\s*$|^https?:\/\/\S+/i),
    ]),
  });

  readonly videoForm = this.fb.group({
    source: this.fb.control<'customer_photos' | 'ai_only' | 'mixed' | 'customer_videos' | ''>(DEFAULT_VIDEO_SOURCE),
    length: this.fb.control<VideoLengthId>(DEFAULT_LENGTH_ID),
    format: this.fb.control<VideoFormatId>(DEFAULT_VIDEO_FORMAT),
    subtitles: this.fb.control<'none' | 'selected' | 'full'>('none'),
    subtitlesKaraoke: this.fb.control(false),
    subtitlesKaraokeHighlightMode: this.fb.control<'word' | 'surround'>('word'),
    subtitlesColor: this.fb.control(DEFAULT_SUBTITLES_COLOR),
    subtitlesHighlightColor: this.fb.control(DEFAULT_SUBTITLES_HIGHLIGHT_COLOR),
    revisionNotes: this.fb.control('', Validators.maxLength(FIELD_LIMITS.videoRevisionNotes)),
  });

  readonly projectDetailsForm = this.fb.group({
    personName: this.fb.control('', [Validators.required, Validators.maxLength(FIELD_LIMITS.personName)]),
    occasionId: this.fb.control<OccasionId | ''>('', Validators.required),
    customOccasion: this.fb.control('', Validators.maxLength(FIELD_LIMITS.occasion)),
    eventDate: this.fb.control('', [
      Validators.required,
      (control) => {
        const value = String(control.value ?? '').trim();
        if (!value) return null;
        const parsed = parseHeIlDateToIso(value);
        if (!parsed) return { invalidDate: true };
        return isIsoDateBeforeToday(parsed) ? { pastDate: true } : null;
      },
    ]),
    age: this.fb.control('', Validators.maxLength(FIELD_LIMITS.age)),
    relationship: this.fb.control('', Validators.maxLength(FIELD_LIMITS.relationship)),
    characterTraits: this.fb.control('', Validators.maxLength(FIELD_LIMITS.characterTraits)),
    hobbies: this.fb.control('', Validators.maxLength(FIELD_LIMITS.hobbies)),
    occupation: this.fb.control('', Validators.maxLength(FIELD_LIMITS.occupation)),
    peopleToMention: this.fb.control('', Validators.maxLength(FIELD_LIMITS.peopleToMention)),
    desiredAtmosphere: this.fb.control('', Validators.maxLength(FIELD_LIMITS.desiredAtmosphere)),
    story: this.fb.control('', [
      Validators.required,
      Validators.minLength(10),
      Validators.maxLength(FIELD_LIMITS.story),
    ]),
    additionalNotes: this.fb.control('', Validators.maxLength(FIELD_LIMITS.projectAdditionalNotes)),
    finalNotes: this.fb.control('', Validators.maxLength(FIELD_LIMITS.finalNotes)),
  });

  readonly weddingForm = this.fb.group({
    partner1Name: this.fb.control('', [
      Validators.required,
      Validators.maxLength(FIELD_LIMITS.personName),
    ]),
    partner2Name: this.fb.control('', [
      Validators.required,
      Validators.maxLength(FIELD_LIMITS.personName),
    ]),
    whoPrepares: this.fb.control<WeddingPreparer | ''>('', Validators.required),
    preparerRelation: this.fb.control('', Validators.maxLength(FIELD_LIMITS.preparerRelation)),
    partner1About: this.fb.control('', [
      Validators.required,
      Validators.minLength(5),
      Validators.maxLength(FIELD_LIMITS.partnerAbout),
    ]),
    partner2About: this.fb.control('', [
      Validators.required,
      Validators.minLength(5),
      Validators.maxLength(FIELD_LIMITS.partnerAbout),
    ]),
    howMet: this.fb.control('', [
      Validators.required,
      Validators.minLength(10),
      Validators.maxLength(FIELD_LIMITS.howMet),
    ]),
    lifeTogether: this.fb.control('', [
      Validators.required,
      Validators.minLength(10),
      Validators.maxLength(FIELD_LIMITS.lifeTogether),
    ]),
    hasNicknames: this.fb.control(false),
    nicknames: this.fb.control('', Validators.maxLength(FIELD_LIMITS.nicknames)),
    hasPet: this.fb.control(false),
    petDetails: this.fb.control('', Validators.maxLength(FIELD_LIMITS.petDetails)),
    vibe: this.fb.control<WeddingVibe | ''>('', Validators.required),
    customVibe: this.fb.control('', Validators.maxLength(FIELD_LIMITS.customVibe)),
    mustInclude: this.fb.control<WeddingMustInclude | ''>(''),
    proposalStory: this.fb.control('', Validators.maxLength(FIELD_LIMITS.proposalStory)),
    memorableMoment: this.fb.control('', Validators.maxLength(FIELD_LIMITS.memorableMoment)),
    additionalNotes: this.fb.control('', Validators.maxLength(FIELD_LIMITS.projectAdditionalNotes)),
  });

  readonly contactForm = this.fb.group({
    name: this.fb.control('', [Validators.required, Validators.maxLength(FIELD_LIMITS.contactName)]),
    phone: this.fb.control('', [
      Validators.required,
      Validators.pattern(/^[0-9+\-\s()]{7,20}$/),
      Validators.maxLength(FIELD_LIMITS.contactPhone),
    ]),
    email: this.fb.control('', [
      Validators.required,
      Validators.email,
      Validators.maxLength(FIELD_LIMITS.contactEmail),
    ]),
    message: this.fb.control('', Validators.maxLength(FIELD_LIMITS.contactMessage)),
    couponCode: this.fb.control('', Validators.maxLength(40)),
    mediaRightsConsent: this.fb.control(false, Validators.requiredTrue),
    contactPermissionConsent: this.fb.control(false, Validators.requiredTrue),
    termsConsent: this.fb.control(false, Validators.requiredTrue),
  });

  constructor() {
    if (this.isWeddingsMode()) {
      this.projectDetailsForm.controls.personName.setValidators([
        Validators.maxLength(FIELD_LIMITS.personName),
      ]);
      this.projectDetailsForm.controls.occasionId.clearValidators();
      this.projectDetailsForm.controls.story.setValidators([Validators.maxLength(FIELD_LIMITS.story)]);
      this.projectDetailsForm.controls.personName.updateValueAndValidity({ emitEvent: false });
      this.projectDetailsForm.controls.occasionId.updateValueAndValidity({ emitEvent: false });
      this.projectDetailsForm.controls.story.updateValueAndValidity({ emitEvent: false });
      this.projectDetailsForm.patchValue({ occasionId: 'wedding' }, { emitEvent: false });
    }

    const saved = loadConfiguratorState(this.experienceMode());
    if (saved) {
      this.applyPersistedFormState(saved);
      this.productPricingByProduct.set(saved.productPricingByProduct ?? {});
      const savedIncludesVideo =
        saved.mainProduct === 'video_existing_song' || saved.mainProduct === 'video_new_song';

      if (savedIncludesVideo) {
        if (saved.inquiryFolderId && !isLegacyInquiryFolderId(saved.inquiryFolderId)) {
          this.inquiryFolderId.set(saved.inquiryFolderId);
        } else if (saved.inquiryFolderId && isLegacyInquiryFolderId(saved.inquiryFolderId)) {
          this.inquiryFolderId.set('');
        }
        if (saved.inquiryReferenceId) {
          this.inquiryReferenceId.set(saved.inquiryReferenceId);
        }
        void this.restoreUploadedFilesFromStore(saved.uploadedFiles ?? []);
      } else {
        this.inquiryFolderId.set('');
        void this.clearPersistedUploadFiles(saved.uploadedFiles ?? []);
        this.persistState();
      }
    }
    this.ensureSongLengthDefault();
    if (this.isWeddingsMode()) {
      this.syncWeddingDetailsIntoProjectForm();
    }
    if (saved && (saved.mainProduct || saved.currentStepIndex > 0)) {
      queueMicrotask(() => this.noteConfiguratorEntry('resumed_draft', true));
    }

    merge(
      this.songForm.valueChanges,
      this.videoForm.valueChanges,
      this.projectDetailsForm.valueChanges,
      this.weddingForm.valueChanges,
      this.contactForm.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.formRevision.update((value) => value + 1);
        if (this.isWeddingsMode()) {
          this.syncWeddingDetailsIntoProjectForm();
        }
        this.persistState();
      });

    this.songForm.controls.length.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((length) => {
        const normalized = normalizeLengthId(length);
        if (this.mainProduct() === 'video_new_song' && normalized) {
          this.videoForm.controls.length.setValue(normalized, { emitEvent: false });
        }
      });
  }

  private weddingValue() {
    this.formRevision();
    return this.weddingForm.getRawValue();
  }

  setExperienceMode(mode: ExperienceMode): void {
    this.experienceMode.set(mode);
    if (mode === 'weddings') {
      this.projectDetailsForm.patchValue({ occasionId: 'wedding' }, { emitEvent: false });
      this.syncWeddingDetailsIntoProjectForm();
    }
  }

  private songValue() {
    this.formRevision();
    return this.songForm.getRawValue();
  }

  private videoValue() {
    this.formRevision();
    return this.videoForm.getRawValue();
  }

  private projectDetailsValue() {
    this.formRevision();
    return this.projectDetailsForm.getRawValue();
  }

  private contactValue() {
    this.formRevision();
    return this.contactForm.getRawValue();
  }

  readonly selectedSongStyles = computed(() => parseSongStyles(this.songValue().style));

  readonly occasionId = computed(() => {
    const id = this.projectDetailsValue().occasionId;
    return isOccasionId(id) ? id : null;
  });

  /**
   * Customer-facing occasion label in the active locale. The inquiry payload uses
   * `resolveOccasionLabel` instead, which is always Hebrew for admin consistency.
   */
  readonly occasionLabel = computed(() => {
    const details = this.projectDetailsValue();
    return resolveOccasionDisplayLabel(details.occasionId, details.customOccasion, this.i18n.locale());
  });

  readonly occasionCopy = computed(() =>
    occasionCopyFor(resolveOccasionVoice(this.projectDetailsValue().occasionId)),
  );

  readonly isWeddingOccasion = computed(() => this.occasionId() === 'wedding');

  readonly isCustomOccasion = computed(() => this.occasionId() === 'other');

  readonly songCustomStyleText = computed(() => this.songValue().customStyle);

  readonly songCustomStyleTouched = computed(() => {
    this.formRevision();
    return this.songForm.controls.customStyle.touched;
  });

  readonly isFullExperience = computed(() => this.mainProduct() === 'video_new_song');

  readonly includesNewSong = computed(
    () => this.mainProduct() === 'song_only' || this.mainProduct() === 'video_new_song',
  );
  readonly includesVideo = computed(
    () => this.mainProduct() === 'video_existing_song' || this.mainProduct() === 'video_new_song',
  );
  readonly requiresExistingSongRights = computed(() => this.mainProduct() === 'video_existing_song');

  readonly subtitleStyle = computed(() => {
    const video = this.videoValue();
    const hasSubtitles = video.subtitles === 'selected' || video.subtitles === 'full';
    return {
      hasSubtitles,
      karaoke: Boolean(video.subtitlesKaraoke),
      karaokeHighlightMode:
        video.subtitlesKaraokeHighlightMode === 'surround' ? ('surround' as const) : ('word' as const),
      color: normalizeHexColor(video.subtitlesColor, DEFAULT_SUBTITLES_COLOR),
      highlightColor: normalizeHexColor(
        video.subtitlesHighlightColor,
        DEFAULT_SUBTITLES_HIGHLIGHT_COLOR,
      ),
      notes: video.revisionNotes.trim(),
    };
  });

  readonly requiresUploadStep = computed(() => this.includesVideo());

  readonly visibleSteps = computed(() =>
    this.steps.filter((step) => this.isStepVisible(step.id)),
  );

  readonly pricingSelection = computed<PricingSelection>(() => {
    const songLength = this.songValue().length;
    return {
      mainProduct: this.mainProduct() ?? 'song_only',
      videoSource: this.includesVideo() ? DEFAULT_VIDEO_SOURCE : undefined,
      videoLength: resolveVideoLength(this.videoValue().length),
      songLength: normalizeSongLengthId(songLength) || undefined,
      videoFormat: this.videoValue().format,
      subtitles: this.videoValue().subtitles,
      addons: this.addons(),
      couponCode: this.appliedCouponCode() ?? undefined,
    };
  });

  readonly priceBreakdown = computed<PriceBreakdown | null>(() =>
    this.mainProduct() ? this.pricingCalculator.calculate(this.pricingSelection()) : null,
  );

  readonly originalPriceTotal = computed<number | null>(() =>
    this.mainProduct() ? this.pricingCalculator.calculateOriginal(this.pricingSelection()).total : null,
  );

  estimateTotals(overrides: Partial<PricingSelection> = {}): PriceTotals {
    const current = this.pricingSelection();
    const selection: PricingSelection = {
      ...current,
      ...overrides,
      addons: overrides.addons ?? current.addons,
    };
    return this.pricingCalculator.estimateTotals(selection);
  }

  readonly isProductStepValid = computed(() => this.mainProduct() !== null);

  readonly isSongStepValid = computed(() => {
    if (!this.mainProduct()) return false;
    const value = this.songValue();
    if (this.songForm.controls.additionalNotes.invalid) return false;
    if (this.isWeddingsMode()) {
      const wedding = this.weddingValue();
      if (!wedding.vibe) return false;
      if (wedding.vibe === 'other' && !wedding.customVibe.trim()) return false;
    }
    if (this.requiresExistingSongRights()) {
      return value.existingSongName.trim().length > 0 && isValidExistingSongLink(value.existingSongLink);
    }
    if (this.includesNewSong()) {
      if (!value.length) return false;
      const styles = parseSongStyles(value.style);
      if (styles.length === 0) return false;
      if (!isVocalistId(value.vocalist)) return false;
      const onlyOther = styles.length === 1 && styles[0] === 'אחר';
      if (onlyOther && value.customStyle.trim().length === 0) return false;
      return true;
    }
    return true;
  });

  readonly isVideoStepValid = computed(() => {
    if (!this.includesVideo()) return true;
    const value = this.videoValue();
    return Boolean(value.length && value.format && value.subtitles);
  });

  readonly isDetailsStepValid = computed(() => {
    this.formRevision();
    if (this.isWeddingsMode()) {
      return (
        isWeddingDetailsComplete(this.weddingValue()) &&
        this.projectDetailsForm.controls.eventDate.valid
      );
    }
    if (this.isWeddingOccasion()) return false;
    return this.projectDetailsForm.valid && this.isOccasionSelectionValid();
  });

  readonly isUploadStepValid = computed(() => {
    this.formRevision();
    this.uploadedFiles();
    if (!this.requiresUploadStep()) return true;
    const images = this.uploadedFiles().filter((file) => file.type === 'image');
    const videos = this.uploadedFiles().filter((file) => file.type === 'video');
    if (images.some((file) => file.status === 'error') || videos.some((file) => file.status === 'error')) return false;
    const imageCount = this.uploadImageCount();
    const videoCount = this.uploadVideoCount();
    return (
      imageCount >= this.minimumRequiredImages() &&
      imageCount <= this.maximumAllowedImages() &&
      videoCount <= this.maximumAllowedVideos()
    );
  });

  readonly selectedVideoLengthId = computed((): VideoLengthId => {
    this.formRevision();
    if (this.mainProduct() === 'video_new_song') {
      const length = this.songForm.controls.length.value;
      return normalizeLengthId(length) || DEFAULT_LENGTH_ID;
    }
    return resolveVideoLength(this.videoForm.controls.length.value);
  });

  readonly minimumRequiredImages = computed(() =>
    getMinimumImageCountForVideoLength(this.selectedVideoLengthId()),
  );

  readonly recommendedMaxImages = computed(() =>
    getRecommendedMaxImageCountForVideoLength(this.selectedVideoLengthId()),
  );

  readonly maximumAllowedImages = computed(() =>
    getMaximumImageCountForVideoLength(this.selectedVideoLengthId()),
  );

  readonly maximumAllowedVideos = computed(() =>
    getMaximumVideoCountForVideoLength(this.selectedVideoLengthId()),
  );

  readonly uploadImageCount = computed(
    () => this.uploadedFiles().filter((file) => file.type === 'image').length,
  );

  readonly uploadVideoCount = computed(
    () => this.uploadedFiles().filter((file) => file.type === 'video').length,
  );

  readonly pendingImageCount = computed(
    () => this.uploadedFiles().filter((file) => file.type === 'image' && file.status === 'pending').length,
  );

  readonly remainingRequiredImages = computed(() =>
    Math.max(0, this.minimumRequiredImages() - this.uploadImageCount()),
  );

  readonly uploadProgressLabelHe = computed(() => {
    const count = this.uploadImageCount();
    const minimum = this.minimumRequiredImages();
    const remaining = this.remainingRequiredImages();
    return this.i18n.tf('upload.progress', { remaining, minimum, count });
  });

  readonly uploadLimitExceededLabelHe = computed(() => {
    const count = this.uploadImageCount();
    const maximum = this.maximumAllowedImages();
    const excess = count - maximum;
    return this.i18n.tf('upload.limitExceeded', { excess, maximum, count });
  });

  readonly uploadVideoLimitExceededLabelHe = computed(() => {
    const count = this.uploadVideoCount();
    const maximum = this.maximumAllowedVideos();
    const excess = Math.max(0, count - maximum);
    return this.i18n.tf('upload.videoLimitExceeded', { excess, maximum });
  });

  readonly submitStatusLabel = computed(() => {
    const phase = this.submitPhase();
    if (phase === 'uploading') {
      const progress = this.submitUploadProgress();
      if (progress && progress.total > 0) {
        return this.i18n.tf('config.submit.uploadingProgress', {
          completed: progress.completed,
          total: progress.total,
        });
      }
      return this.i18n.t('config.submit.uploading');
    }
    if (phase === 'sending') {
      return this.i18n.t('config.submit.sending');
    }
    return this.i18n.t('config.submit.working');
  });

  readonly isExtrasStepValid = computed(() => {
    this.formRevision();
    // Only the extras controls — not the whole projectDetailsForm (story/date/etc.).
    // Requiring the full form here made "Next" on the notes screen a silent no-op.
    const form = this.projectDetailsForm.controls;
    return (
      form.age.valid &&
      form.relationship.valid &&
      form.occupation.valid &&
      form.characterTraits.valid &&
      form.hobbies.valid &&
      form.additionalNotes.valid
    );
  });

  readonly isSummaryStepValid = computed(() => {
    this.formRevision();
    return this.projectDetailsForm.controls.finalNotes.valid;
  });

  readonly isContactStepValid = computed(() => {
    this.formRevision();
    return this.contactForm.valid;
  });

  readonly isSubmissionValid = computed(() => {
    this.formRevision();
    this.uploadedFiles();
    return this.visibleSteps().every((step) => this.isStepValid(step.id));
  });

  readonly submissionValidationMessage = computed(() => {
    this.formRevision();
    this.uploadedFiles();
    const messages = this.visibleSteps()
      .filter((step) => !this.isStepValid(step.id))
      .map((step) => this.getStepValidationMessage(step.id));
    return messages.length ? messages.join('\n') : null;
  });

  isStepVisible(id: ConfiguratorStepId): boolean {
    return isConfiguratorStepVisible(id, this.mainProduct(), this.experienceMode());
  }

  isStepValid(id: ConfiguratorStepId): boolean {
    switch (id) {
      case 'product':
        return this.isProductStepValid();
      case 'song':
        return this.isSongStepValid();
      case 'video':
        return this.isVideoStepValid();
      case 'details':
        return this.isDetailsStepValid();
      case 'extras':
        return this.isExtrasStepValid();
      case 'upload':
        return this.isUploadStepValid();
      case 'summary':
        return this.isSummaryStepValid();
      case 'contact':
        return this.isContactStepValid();
      default:
        return false;
    }
  }

  readonly currentStep = computed(() => this.visibleSteps()[this.currentStepIndex()]);

  readonly subStepIndex = signal(0);

  readonly currentScreens = computed(() =>
    screensForStep(this.currentStep()?.id, this.mainProduct(), this.experienceMode()),
  );

  readonly subStepPosition = computed(() => {
    const total = this.currentScreens().length;
    if (total <= 0) return 0;
    return Math.min(this.subStepIndex(), total - 1);
  });

  readonly activeScreen = computed(() => {
    const screens = this.currentScreens();
    return screens[this.subStepPosition()] ?? screens[0] ?? { skippable: false };
  });

  readonly managesOwnAdvance = computed(() => {
    const id = this.currentStep()?.id;
    return id === 'product';
  });

  readonly canContinueForward = computed(() => {
    const step = this.currentStep()?.id;
    if (!step) return false;
    if (step === 'song') return this.isActiveSongScreenReady();
    if (step === 'details') return this.isActiveDetailsScreenReady();
    if (step === 'video') return this.isActiveVideoScreenReady();
    if (step === 'extras') return this.isActiveExtrasScreenReady();
    if (step === 'upload') return this.isActiveUploadScreenReady();
    return this.isStepValid(step);
  });

  readonly forwardValidationMessage = computed(() => {
    if (this.canContinueForward()) return null;
    const step = this.currentStep()?.id;
    if (step === 'song') return this.getSongStepValidationMessage();
    if (step === 'details') return this.getActiveDetailsMessage();
    if (step === 'extras') return this.getActiveExtrasMessage();
    if (step === 'upload') return this.getUploadStepValidationMessage();
    const current = this.currentStep();
    if (!current || this.isStepValid(current.id)) return this.i18n.t('validation.completeStep');
    return this.getStepValidationMessage(current.id);
  });

  readonly isUploadIntroScreen = computed(
    () => this.currentStep()?.id === 'upload' && this.activeScreen().field === 'uploadIntro',
  );

  readonly isUploadOrganizeScreen = computed(
    () => this.currentStep()?.id === 'upload' && this.activeScreen().field === 'uploadOrganize',
  );

  readonly isCurrentStepValid = computed(() => {
    const step = this.currentStep();
    if (!step) return false;
    if (step.id === 'upload') {
      this.uploadedFiles();
      this.selectedVideoLengthId();
      return this.isUploadStepValid();
    }
    return this.isStepValid(step.id);
  });

  readonly currentStepValidationMessage = computed(() => {
    const step = this.currentStep();
    if (!step || this.isStepValid(step.id)) return null;
    return this.getStepValidationMessage(step.id);
  });

  getStepValidationMessage(id: ConfiguratorStepId): string {
    switch (id) {
      case 'product':
        return this.i18n.t('validation.productRequired');
      case 'song':
        return this.getSongStepValidationMessage();
      case 'video':
        return this.i18n.t('validation.videoDetailsRequired');
      case 'details':
        return this.getDetailsStepValidationMessage();
      case 'extras':
        return this.getDetailsStepValidationMessage();
      case 'upload':
        return this.getUploadStepValidationMessage();
      case 'summary':
        return this.i18n.t('validation.completeStep');
      case 'contact':
        return this.getContactStepValidationMessage();
      default:
        return this.i18n.t('validation.completeStep');
    }
  }

  private getSongStepValidationMessage(): string {
    this.formRevision();
    const value = this.songValue();
    const field = this.activeScreen().field;
    if (field === 'vibe') {
      const wedding = this.weddingValue();
      if (wedding.vibe === 'other' && !wedding.customVibe.trim()) {
        return this.i18n.t('validation.wedding.customVibe');
      }
      return this.i18n.t('validation.wedding.vibe');
    }

    if (this.requiresExistingSongRights()) {
      if (value.existingSongName.trim().length === 0) {
        return this.i18n.t('validation.songNameRequired');
      }
      if (!isValidExistingSongLink(value.existingSongLink)) {
        return this.i18n.t('validation.songLinkRequired');
      }
    }

    if (this.includesNewSong()) {
      const styles = parseSongStyles(value.style);
      if (styles.length === 0) {
        return this.i18n.t('validation.songStyleRequired');
      }
      if (styles.length === 1 && styles[0] === 'אחר' && value.customStyle.trim().length === 0) {
        return this.i18n.t('validation.songCustomStyleRequired');
      }
      if (!isVocalistId(value.vocalist)) {
        return this.i18n.t('validation.vocalistRequired');
      }
      if (!value.length) {
        return this.i18n.t('validation.songLengthRequired');
      }
    }

    if (this.songForm.controls.mood.invalid) {
      return this.i18n.t('validation.moodTooLong');
    }
    if (this.songForm.controls.namesToInclude.invalid) {
      return this.i18n.t('validation.namesTooLong');
    }
    if (this.songForm.controls.importantWords.invalid) {
      return this.i18n.t('validation.wordsTooLong');
    }
    if (this.songForm.controls.excludedTopics.invalid) {
      return this.i18n.t('validation.topicsTooLong');
    }
    if (this.songForm.controls.additionalNotes.invalid) {
      return this.i18n.t('validation.songNotesTooLong');
    }

    return this.i18n.t('validation.songDetailsRequired');
  }

  private getDetailsStepValidationMessage(): string {
    this.formRevision();
    if (this.isWeddingsMode()) {
      const screens = screensForStep('details', this.mainProduct(), 'weddings');
      for (const screen of screens) {
        if (!this.isActiveWeddingScreenReady(screen.field)) {
          return this.getActiveWeddingDetailsMessage(screen.field);
        }
      }
      return this.i18n.t('validation.completeStep');
    }

    const missing: string[] = [];
    const form = this.projectDetailsForm;

    if (form.controls.personName.invalid) {
      missing.push(this.i18n.t('validation.missing.personName'));
    }
    if (!this.isOccasionSelectionValid()) {
      missing.push(this.i18n.t('validation.missing.occasion'));
    }
    if (form.controls.story.hasError('required') || form.controls.story.hasError('minlength')) {
      missing.push(this.i18n.t('validation.missing.story'));
    }
    if (form.controls.eventDate.hasError('required')) {
      missing.push(this.i18n.t('validation.missing.eventDate'));
    }
    if (form.controls.eventDate.hasError('pastDate')) {
      return this.i18n.t('validation.eventDatePast');
    }
    if (form.controls.eventDate.hasError('invalidDate')) {
      return this.i18n.t('validation.eventDateInvalid');
    }

    if (missing.length === 1) {
      return this.i18n.tf('validation.completeFields', { fields: missing[0] });
    }
    if (missing.length > 1) {
      return this.i18n.tf('validation.completeFields', { fields: missing.join(', ') });
    }

    return this.i18n.t('validation.requiredFields');
  }

  private getUploadStepValidationMessage(): string {
    const images = this.uploadedFiles().filter((file) => file.type === 'image');
    const videos = this.uploadedFiles().filter((file) => file.type === 'video');

    if (images.some((file) => file.status === 'error') || videos.some((file) => file.status === 'error')) {
      return this.i18n.t('upload.error.unsavedFiles');
    }

    const count = this.uploadImageCount();
    const videoCount = this.uploadVideoCount();

    if (count > this.maximumAllowedImages()) {
      return this.uploadLimitExceededLabelHe();
    }

    if (videoCount > this.maximumAllowedVideos()) {
      return this.uploadVideoLimitExceededLabelHe();
    }

    if (count < this.minimumRequiredImages()) {
      return this.uploadProgressLabelHe();
    }

    return this.i18n.t('validation.photosRequired');
  }

  private getContactStepValidationMessage(): string {
    this.formRevision();
    const missing: string[] = [];
    const form = this.contactForm;

    if (form.controls.name.invalid) {
      missing.push(this.i18n.t('validation.missing.fullName'));
    }
    if (form.controls.phone.invalid) {
      missing.push(this.i18n.t('validation.missing.phone'));
    }
    if (form.controls.email.invalid) {
      missing.push(this.i18n.t('validation.missing.email'));
    }
    if (form.controls.mediaRightsConsent.invalid) {
      missing.push(this.i18n.t('validation.missing.materialsConsent'));
    }
    if (form.controls.contactPermissionConsent.invalid) {
      missing.push(this.i18n.t('validation.missing.contactConsent'));
    }
    if (form.controls.termsConsent.invalid) {
      missing.push(this.i18n.t('validation.missing.termsConsent'));
    }

    if (missing.length === 1) {
      return this.i18n.tf('validation.completeFields', { fields: missing[0] });
    }
    if (missing.length > 1) {
      return this.i18n.tf('validation.completeFields', { fields: missing.join(', ') });
    }

    return this.i18n.t('validation.contactDetailsRequired');
  }

  onCouponDraftChange(): void {
    this.couponApplyError.set(false);
  }

  applyCoupon(): void {
    const normalized = normalizeCouponCode(this.contactForm.controls.couponCode.value);
    if (!normalized) {
      this.couponApplyError.set(false);
      return;
    }
    const coupon = resolveCoupon(normalized);
    if (coupon) {
      this.appliedCouponCode.set(coupon.code);
      this.couponApplyError.set(false);
      this.persistState();
      this.analytics.track('coupon_result', {
        ...this.funnelParams(),
        result: 'applied',
        percent: couponDiscountPercent(coupon.code),
      });
      return;
    }
    this.couponApplyError.set(true);
    this.analytics.track('coupon_result', { ...this.funnelParams(), result: 'invalid' });
  }

  appliedCouponPercent(): number {
    return couponDiscountPercent(this.appliedCouponCode());
  }

  removeCoupon(): void {
    if (!this.appliedCouponCode()) return;
    this.appliedCouponCode.set(null);
    this.couponApplyError.set(false);
    this.persistState();
    this.analytics.track('coupon_result', { ...this.funnelParams(), result: 'removed' });
  }

  selectMainProduct(id: MainProductId): void {
    if (this.submitResult()) {
      this.reset();
    }

    const previous = this.mainProduct();
    if (previous === id) {
      this.persistState();
      return;
    }

    if (previous) {
      this.productPricingByProduct.update((map) => ({
        ...map,
        [previous]: this.capturePricingSnapshot(),
      }));
    }

    this.mainProduct.set(id);
    if (id === 'song_only') {
      this.clearStoredUploads();
    }
    if (id === 'video_existing_song' || id === 'video_new_song') {
      this.videoForm.controls.source.setValue(DEFAULT_VIDEO_SOURCE, { emitEvent: false });
    }

    const savedSnapshot = this.productPricingByProduct()[id];
    if (savedSnapshot) {
      this.applyPricingSnapshot(savedSnapshot, id);
    } else {
      this.applyPricingDefaults();
    }

    this.ensureSongLengthDefault();
    this.persistState();
  }

  beginWithPackage(id: MainProductId): void {
    // Clears a completed submission first (via selectMainProduct), then jumps to details.
    this.selectMainProduct(id);
    this.noteConfiguratorEntry('pricing_card', false);
    this.analytics.track('configurator_step_complete', this.funnelParams({ step_id: 'product', screen_field: 'product' }));
    // Skip scroll hold — the pricing CTA scrolls to the configurator on purpose.
    this.navigateToStep(1, 0, { holdScroll: false });
  }

  isAddonSelected(id: AddonId): boolean {
    return this.addons().includes(id);
  }

  selectVocalist(id: VocalistId): void {
    this.songForm.controls.vocalist.setValue(id);
    this.songForm.controls.vocalist.markAsTouched();
  }

  clearVocalist(): void {
    this.songForm.controls.vocalist.setValue('');
    this.songForm.controls.vocalist.markAsTouched();
  }

  private capturePricingSnapshot(): ProductPricingSnapshot {
    const songLength = resolveSongLength(this.songForm.controls.length.value, this.mainProduct());
    return {
      songLength,
      videoLength: resolveVideoLength(this.videoForm.controls.length.value),
      videoFormat: this.videoForm.controls.format.value || DEFAULT_VIDEO_FORMAT,
      subtitles: this.videoForm.controls.subtitles.value || 'none',
      subtitlesKaraoke: this.videoForm.controls.subtitlesKaraoke.value,
      subtitlesKaraokeHighlightMode:
        this.videoForm.controls.subtitlesKaraokeHighlightMode.value === 'surround'
          ? 'surround'
          : 'word',
      subtitlesColor: normalizeHexColor(
        this.videoForm.controls.subtitlesColor.value,
        DEFAULT_SUBTITLES_COLOR,
      ),
      subtitlesHighlightColor: normalizeHexColor(
        this.videoForm.controls.subtitlesHighlightColor.value,
        DEFAULT_SUBTITLES_HIGHLIGHT_COLOR,
      ),
      revisionNotes: this.videoForm.controls.revisionNotes.value.trim(),
      addons: [...this.addons()],
    };
  }

  private applyPricingDefaults(): void {
    this.songForm.controls.length.setValue(DEFAULT_LENGTH_ID, { emitEvent: false });
    this.videoForm.controls.length.setValue(DEFAULT_LENGTH_ID, { emitEvent: false });
    this.videoForm.controls.format.setValue(DEFAULT_VIDEO_FORMAT, { emitEvent: false });
    this.videoForm.controls.subtitles.setValue('none', { emitEvent: false });
    this.videoForm.controls.subtitlesKaraoke.setValue(false, { emitEvent: false });
    this.videoForm.controls.subtitlesKaraokeHighlightMode.setValue('word', { emitEvent: false });
    this.videoForm.controls.subtitlesColor.setValue(DEFAULT_SUBTITLES_COLOR, { emitEvent: false });
    this.videoForm.controls.subtitlesHighlightColor.setValue(DEFAULT_SUBTITLES_HIGHLIGHT_COLOR, {
      emitEvent: false,
    });
    this.videoForm.controls.revisionNotes.setValue('', { emitEvent: false });
    const product = this.mainProduct();
    this.addons.set(product ? filterAddonsForProduct([], product) : []);
  }

  private applyPricingSnapshot(snapshot: ProductPricingSnapshot, product: MainProductId): void {
    this.songForm.controls.length.setValue(resolveSongLength(snapshot.songLength, product), { emitEvent: false });
    this.videoForm.controls.length.setValue(resolveVideoLength(snapshot.videoLength), { emitEvent: false });
    this.videoForm.controls.format.setValue(normalizeVideoFormatId(snapshot.videoFormat), { emitEvent: false });
    const subtitles = snapshot.subtitles === 'selected' || snapshot.subtitles === 'full' ? snapshot.subtitles : 'none';
    this.videoForm.controls.subtitles.setValue(subtitles, { emitEvent: false });
    this.videoForm.controls.subtitlesKaraoke.setValue(Boolean(snapshot.subtitlesKaraoke), { emitEvent: false });
    this.videoForm.controls.subtitlesKaraokeHighlightMode.setValue(
      snapshot.subtitlesKaraokeHighlightMode === 'surround' ? 'surround' : 'word',
      { emitEvent: false },
    );
    this.videoForm.controls.subtitlesColor.setValue(
      normalizeHexColor(snapshot.subtitlesColor, DEFAULT_SUBTITLES_COLOR),
      { emitEvent: false },
    );
    this.videoForm.controls.subtitlesHighlightColor.setValue(
      normalizeHexColor(snapshot.subtitlesHighlightColor, DEFAULT_SUBTITLES_HIGHLIGHT_COLOR),
      { emitEvent: false },
    );
    this.videoForm.controls.revisionNotes.setValue(snapshot.revisionNotes ?? '', { emitEvent: false });
    this.addons.set(filterAddonsForProduct(snapshot.addons ?? [], product));
  }

  isSongStyleSelected(style: string): boolean {
    return this.selectedSongStyles().includes(style);
  }

  private isOtherStyleOnly(): boolean {
    const styles = this.selectedSongStyles();
    return styles.length === 1 && styles[0] === 'אחר';
  }

  markSongCustomStyleTouched(): void {
    this.songForm.controls.customStyle.markAsTouched();
    this.formRevision.update((value) => value + 1);
  }

  toggleSongStyle(style: string): void {
    const current = parseSongStyles(this.songForm.controls.style.value);
    const withoutSurprise = current.filter((item) => item !== SURPRISE_SONG_STYLE);

    if (style === SURPRISE_SONG_STYLE) {
      const next = current.includes(SURPRISE_SONG_STYLE) ? [] : [SURPRISE_SONG_STYLE];
      this.songForm.controls.style.setValue(joinSongStyles(next));
    } else if (style === 'אחר') {
      const next = withoutSurprise.includes('אחר')
        ? withoutSurprise.filter((item) => item !== 'אחר')
        : [...withoutSurprise, 'אחר'];
      this.songForm.controls.style.setValue(joinSongStyles(next));
    } else {
      const next = withoutSurprise.includes(style)
        ? withoutSurprise.filter((item) => item !== style)
        : [...withoutSurprise, style];
      this.songForm.controls.style.setValue(joinSongStyles(next));
    }

    this.songForm.controls.style.markAsTouched();
    this.formRevision.update((value) => value + 1);
  }

  private getContactNameForUpload(): string {
    const name = this.contactForm.getRawValue().name.trim();
    if (!name) {
      throw new UserFacingError(this.i18n.t('validation.contactNameBeforeSubmit'));
    }
    return name;
  }

  private resolveInquiryFolderIdForSubmit(): string | undefined {
    const folderIds = [
      ...new Set(
        this.uploadedFiles()
          .filter((file) => file.status === 'complete' && file.storageKey)
          .map((file) => extractInquiryFolderId(file.storageKey))
          .filter((folderId): folderId is string => Boolean(folderId)),
      ),
    ];

    if (folderIds.length > 1) {
      throw new UserFacingError(this.i18n.t('upload.error.multipleFolders'));
    }

    if (folderIds.length === 1) {
      this.inquiryFolderId.set(folderIds[0]!);
      return folderIds[0];
    }

    return undefined;
  }

  private toUploadedFilePayload(
    file: UploadedFileReference,
  ): {
    id: string;
    type: UploadedFileReference['type'];
    name: string;
    storageKey: string;
    url?: string;
    durationSeconds?: number;
    note?: string;
    sortOrder?: number;
  } {
    const note = file.note?.trim();
    const payload = {
      id: file.id,
      type: file.type,
      name: file.name,
      storageKey: file.storageKey,
      ...(file.durationSeconds ? { durationSeconds: file.durationSeconds } : {}),
      ...(note ? { note } : {}),
      ...(typeof file.sortOrder === 'number' && file.sortOrder > 0
        ? { sortOrder: file.sortOrder }
        : {}),
    };

    return payload;
  }

  private uploadFolderIdForRequest(): string | undefined {
    const current = this.inquiryFolderId();
    if (!current || isLegacyInquiryFolderId(current)) {
      return undefined;
    }
    return current;
  }

  toggleAddon(id: AddonId): void {
    if (!isSelectableAddon(id)) return;
    this.addons.update((current) =>
      current.includes(id) ? current.filter((addonId) => addonId !== id) : [...current, id],
    );
    this.persistState();
  }

  addUploadedFile(file: UploadedFileReference): void {
    this.uploadedFiles.update((files) => [...files, file]);
    this.persistState();
  }

  updateUploadedFile(id: string, patch: Partial<UploadedFileReference>): void {
    this.uploadedFiles.update((files) =>
      files.map((file) => {
        if (file.id !== id) return file;
        if ('previewUrl' in patch) this.revokeReplacedBlobUrl(file.previewUrl, patch.previewUrl);
        if ('lightboxPreviewUrl' in patch) this.revokeReplacedBlobUrl(file.lightboxPreviewUrl, patch.lightboxPreviewUrl);
        return { ...file, ...patch };
      }),
    );
    this.persistState();
  }

  removeUploadedFile(id: string): void {
    this.uploadedFiles.update((files) => {
      const target = files.find((file) => file.id === id);
      if (target) this.revokeUploadedFileUrls(target);
      return renumberOrderedUploads(files.filter((file) => file.id !== id));
    });
    void deleteUploadFile(id);
    this.persistState();
  }

  setUploadedFileNote(id: string, note: string): void {
    const clipped = note.slice(0, FIELD_LIMITS.mediaNote);
    this.uploadedFiles.update((files) => setUploadNote(files, id, clipped));
    this.persistState();
  }

  addUploadedFileToOrder(id: string): void {
    this.uploadedFiles.update((files) => addUploadToOrder(files, id));
    this.persistState();
  }

  removeUploadedFileFromOrder(id: string): void {
    this.uploadedFiles.update((files) => removeUploadFromOrder(files, id));
    this.persistState();
  }

  moveOrderedUploadedFile(id: string, direction: 'up' | 'down'): void {
    this.uploadedFiles.update((files) => moveOrderedUpload(files, id, direction));
    this.persistState();
  }

  acceptsExistingSongLink(value: string): boolean {
    return isValidExistingSongLink(value);
  }

  advanceSubStep(): void {
    this.continueForward();
  }

  continueForward(): void {
    if (this.submitResult()) return;
    if (!this.canContinueForward()) {
      this.noteValidationFailed();
      this.markCurrentStepTouched();
      this.focusBlockingScreen();
      return;
    }
    this.noteConfiguratorEntry('step_continue', false);
    const completed = this.funnelParams();
    const screens = this.currentScreens();
    const index = this.subStepPosition();
    this.analytics.track('configurator_step_complete', completed);
    if (index < screens.length - 1) {
      holdWindowScroll();
      this.subStepIndex.set(index + 1);
      this.persistState();
      this.noteStepView();
      return;
    }
    // Screen-level checks already passed via canContinueForward — advance the step
    // without re-validating unrelated controls on the same form group.
    const total = this.visibleSteps().length;
    const nextIndex = Math.min(this.currentStepIndex() + 1, total - 1);
    this.navigateToStep(nextIndex, 0);
  }

  private isActiveSongScreenReady(): boolean {
    const field = this.activeScreen().field;
    const value = this.songValue();
    if (field === 'optional') {
      return (
        this.songForm.controls.mood.valid &&
        this.songForm.controls.namesToInclude.valid &&
        this.songForm.controls.importantWords.valid &&
        this.songForm.controls.excludedTopics.valid &&
        this.songForm.controls.additionalNotes.valid
      );
    }
    if (field === 'vibe') {
      const wedding = this.weddingValue();
      if (!wedding.vibe) return false;
      if (wedding.vibe === 'other' && !wedding.customVibe.trim()) return false;
      return this.weddingForm.controls.vibe.valid && this.weddingForm.controls.customVibe.valid;
    }
    if (field === 'existingSongName') return value.existingSongName.trim().length > 0;
    if (field === 'existingSongLink') return isValidExistingSongLink(value.existingSongLink);
    if (field === 'styles') {
      const styles = parseSongStyles(value.style);
      if (styles.length === 0) return false;
      if (styles.length === 1 && styles[0] === 'אחר' && value.customStyle.trim().length === 0) return false;
      return true;
    }
    if (field === 'vocalist') {
      return isVocalistId(value.vocalist);
    }
    if (field === 'length') return Boolean(value.length);
    return false;
  }

  private isActiveDetailsScreenReady(): boolean {
    const field = this.activeScreen().field;
    const form = this.projectDetailsForm;
    this.formRevision();
    if (this.isWeddingsMode()) {
      return this.isActiveWeddingScreenReady(field);
    }
    if (field === 'personName') return form.controls.personName.valid;
    if (field === 'occasion') {
      // Wedding projects belong on the dedicated weddings page — block Next here.
      if (this.isWeddingOccasion()) return false;
      return this.isOccasionSelectionValid();
    }
    if (field === 'story') return form.controls.story.valid;
    if (field === 'eventDate') return form.controls.eventDate.valid;
    return false;
  }

  private isActiveWeddingScreenReady(field: string | undefined): boolean {
    const form = this.weddingForm;
    const value = this.weddingValue();
    switch (field) {
      case 'weddingIntro':
        return true;
      case 'coupleNames':
        return form.controls.partner1Name.valid && form.controls.partner2Name.valid;
      case 'whoPrepares':
        if (!value.whoPrepares) return false;
        if (value.whoPrepares === 'friends' || value.whoPrepares === 'family') {
          return form.controls.preparerRelation.valid;
        }
        return true;
      case 'partnerAbout':
        return form.controls.partner1About.valid && form.controls.partner2About.valid;
      case 'howMet':
        return form.controls.howMet.valid;
      case 'lifeTogether': {
        if (!form.controls.lifeTogether.valid) return false;
        if (value.hasNicknames && !value.nicknames.trim()) return false;
        if (value.hasPet && !value.petDetails.trim()) return false;
        return form.controls.nicknames.valid && form.controls.petDetails.valid;
      }
      case 'vibe': {
        if (!form.controls.vibe.valid) return false;
        if (value.vibe === 'other' && !value.customVibe.trim()) return false;
        return form.controls.customVibe.valid;
      }
      case 'mustInclude': {
        const choice = value.mustInclude;
        if (!choice) return true;
        if (choice === 'proposal' || choice === 'both') {
          if (value.proposalStory.trim().length < 5) return false;
        }
        if (choice === 'funny_moment' || choice === 'both') {
          if (value.memorableMoment.trim().length < 5) return false;
        }
        return form.controls.proposalStory.valid && form.controls.memorableMoment.valid;
      }
      case 'weddingNotes':
        return form.controls.additionalNotes.valid;
      case 'eventDate':
        return this.projectDetailsForm.controls.eventDate.valid;
      default:
        return false;
    }
  }

  private isActiveUploadScreenReady(): boolean {
    const field = this.activeScreen().field;
    if (field === 'uploadIntro') return true;
    return this.isUploadStepValid();
  }

  private isActiveVideoScreenReady(): boolean {
    const field = this.activeScreen().field;
    if (field === 'notes') return this.videoForm.controls.revisionNotes.valid;
    return true;
  }

  private isOccasionSelectionValid(): boolean {
    const { occasionId, customOccasion } = this.projectDetailsValue();
    if (!isOccasionId(occasionId)) return false;
    if (occasionId === 'other') return customOccasion.trim().length > 0;
    return true;
  }

  private restoreOccasionSelection(saved: Record<string, string>): void {
    const savedId = String(saved['occasionId'] ?? '');
    if (isOccasionId(savedId)) {
      this.projectDetailsForm.patchValue(
        {
          occasionId: savedId,
          customOccasion: savedId === 'other' ? String(saved['customOccasion'] ?? '') : '',
        },
        { emitEvent: false },
      );
      return;
    }

    const migrated = migrateLegacyOccasion(saved['occasion']);
    this.projectDetailsForm.patchValue(
      {
        occasionId: migrated.occasionId,
        customOccasion: migrated.customOccasion,
      },
      { emitEvent: false },
    );
  }

  private isActiveExtrasScreenReady(): boolean {
    const field = this.activeScreen().field;
    const form = this.projectDetailsForm;
    this.formRevision();
    if (field === 'who') {
      return form.controls.age.valid && form.controls.relationship.valid && form.controls.occupation.valid;
    }
    if (field === 'how') return form.controls.characterTraits.valid && form.controls.hobbies.valid;
    if (field === 'notes') return form.controls.additionalNotes.valid;
    return true;
  }

  private getActiveDetailsMessage(): string {
    const field = this.activeScreen().field;
    const form = this.projectDetailsForm;
    this.formRevision();
    if (this.isWeddingsMode()) {
      return this.getActiveWeddingDetailsMessage(field);
    }
    if (field === 'personName') return this.i18n.t('validation.personNameRequired');
    if (field === 'occasion') {
      if (this.isWeddingOccasion()) {
        return this.i18n.t('validation.occasionWeddingBlocked');
      }
      if (form.controls.occasionId.value === 'other') {
        return this.i18n.t('validation.occasionCustomRequired');
      }
      return this.i18n.t('validation.occasionRequired');
    }
    if (field === 'story') return this.i18n.t('validation.storyRequired');
    if (field === 'eventDate') {
      if (form.controls.eventDate.hasError('required')) return this.i18n.t('validation.eventDateRequired');
      if (form.controls.eventDate.hasError('pastDate')) return this.i18n.t('validation.eventDatePast');
      return this.i18n.t('validation.eventDateInvalid');
    }
    return this.getDetailsStepValidationMessage();
  }

  private getActiveWeddingDetailsMessage(field: string | undefined): string {
    const form = this.weddingForm;
    const value = this.weddingValue();
    switch (field) {
      case 'coupleNames': {
        if (form.controls.partner1Name.invalid && form.controls.partner2Name.invalid) {
          return this.i18n.t('validation.wedding.coupleNames');
        }
        if (form.controls.partner1Name.invalid) {
          return this.i18n.t('validation.wedding.partner1Name');
        }
        if (form.controls.partner2Name.invalid) {
          return this.i18n.t('validation.wedding.partner2Name');
        }
        return this.i18n.t('validation.wedding.coupleNames');
      }
      case 'whoPrepares': {
        if (!value.whoPrepares) {
          return this.productMsg('validation.wedding.whoPrepares');
        }
        if (
          (value.whoPrepares === 'friends' || value.whoPrepares === 'family') &&
          !value.preparerRelation.trim()
        ) {
          return this.i18n.t('validation.wedding.preparerRelation');
        }
        return this.productMsg('validation.wedding.whoPrepares');
      }
      case 'partnerAbout': {
        if (form.controls.partner1About.invalid && form.controls.partner2About.invalid) {
          return this.i18n.t('validation.wedding.partnerAbout');
        }
        if (form.controls.partner1About.invalid) {
          return this.i18n.t('validation.wedding.partner1About');
        }
        if (form.controls.partner2About.invalid) {
          return this.i18n.t('validation.wedding.partner2About');
        }
        return this.i18n.t('validation.wedding.partnerAbout');
      }
      case 'howMet':
        return this.i18n.t('validation.wedding.howMet');
      case 'lifeTogether': {
        if (!form.controls.lifeTogether.valid) {
          return this.i18n.t('validation.wedding.lifeTogether');
        }
        if (value.hasNicknames && !value.nicknames.trim()) {
          return this.i18n.t('validation.wedding.nicknames');
        }
        if (value.hasPet && !value.petDetails.trim()) {
          return this.productMsg('validation.wedding.petDetails');
        }
        return this.i18n.t('validation.wedding.lifeTogether');
      }
      case 'mustInclude': {
        const choice = value.mustInclude;
        if (choice === 'proposal' || choice === 'both') {
          if (value.proposalStory.trim().length < 5) {
            return this.i18n.t('validation.wedding.proposalStory');
          }
        }
        if (choice === 'funny_moment' || choice === 'both') {
          if (value.memorableMoment.trim().length < 5) {
            return this.i18n.t('validation.wedding.memorableMoment');
          }
        }
        return this.i18n.t('validation.wedding.mustInclude');
      }
      case 'eventDate':
        if (this.projectDetailsForm.controls.eventDate.hasError('required')) {
          return this.i18n.t('validation.eventDateRequired');
        }
        if (this.projectDetailsForm.controls.eventDate.hasError('pastDate')) {
          return this.i18n.t('validation.eventDatePast');
        }
        return this.i18n.t('validation.eventDateInvalid');
      default:
        return this.i18n.t('validation.completeStep');
    }
  }

  private getActiveExtrasMessage(): string {
    return this.i18n.t('validation.textTooLong');
  }

  goNext(): void {
    if (this.submitResult()) return;
    if (!this.isCurrentStepValid()) {
      this.noteValidationFailed();
      this.markCurrentStepTouched();
      return;
    }
    this.noteConfiguratorEntry('step_continue', false);
    this.analytics.track('configurator_step_complete', this.funnelParams());
    const total = this.visibleSteps().length;
    const nextIndex = Math.min(this.currentStepIndex() + 1, total - 1);
    this.navigateToStep(nextIndex, 0);
  }

  markCurrentStepTouched(): void {
    const stepId = this.currentStep()?.id;
    switch (stepId) {
      case 'details':
        this.markActiveDetailsTouched();
        break;
      case 'extras':
        this.markActiveExtrasTouched();
        break;
      case 'contact':
        this.contactForm.markAllAsTouched();
        break;
      case 'song':
        this.markActiveSongTouched();
        break;
      default:
        break;
    }
    this.formRevision.update((value) => value + 1);
  }

  goBack(): void {
    if (this.submitResult()) return;
    const from = this.funnelParams();
    this.noteConfiguratorEntry('step_back', false);
    if (this.subStepIndex() > 0) {
      holdWindowScroll();
      this.subStepIndex.update((value) => value - 1);
      this.persistState();
      this.analytics.track('configurator_step_back', { ...from, ...this.directionParams(from) });
      this.noteStepView();
      return;
    }
    const prevIndex = this.currentStepIndex() - 1;
    if (prevIndex < 0) return;
    const prevStep = this.visibleSteps()[prevIndex];
    const last = Math.max(
      0,
      screensForStep(prevStep?.id, this.mainProduct(), this.experienceMode()).length - 1,
    );
    this.navigateToStep(prevIndex, last);
    this.analytics.track('configurator_step_back', { ...from, ...this.directionParams(from) });
  }

  goToStep(index: number): void {
    if (this.submitResult()) return;
    if (index === this.currentStepIndex()) return;
    const from = this.funnelParams();
    this.noteConfiguratorEntry(index < this.currentStepIndex() ? 'step_back' : 'step_continue', false);
    if (index <= this.currentStepIndex()) {
      this.navigateToStep(index, 0);
      this.analytics.track('configurator_step_back', { ...from, ...this.directionParams(from) });
      return;
    }

    for (let i = this.currentStepIndex(); i < index; i++) {
      const step = this.visibleSteps()[i];
      if (!step || !this.isStepValid(step.id)) return;
    }
    this.analytics.track('configurator_step_complete', from);
    this.navigateToStep(index, 0);
  }

  private navigateToStep(
    index: number,
    subStep = 0,
    options: { holdScroll?: boolean } = {},
  ): void {
    if (this.submitResult()) return;
    // Keep the page pinned while step content remounts / height changes (esp. upload ↔ prior).
    // Skip when an intentional page scroll (e.g. package CTA → configurator) is in progress.
    if (options.holdScroll !== false) {
      holdWindowScroll(900);
    }
    this.currentStepIndex.set(index);
    this.subStepIndex.set(subStep);
    this.clearStepErrors(this.visibleSteps()[index]?.id);
    this.persistState();
    if (this.configuratorEntered) this.noteStepView();
  }

  private markActiveDetailsTouched(): void {
    const field = this.activeScreen().field;
    if (this.isWeddingsMode()) {
      this.markActiveWeddingTouched(field);
      return;
    }
    const form = this.projectDetailsForm;
    if (field === 'personName') form.controls.personName.markAsTouched();
    else if (field === 'occasion') {
      form.controls.occasionId.markAsTouched();
      form.controls.customOccasion.markAsTouched();
    } else if (field === 'story') form.controls.story.markAsTouched();
    else if (field === 'eventDate') form.controls.eventDate.markAsTouched();
  }

  private markActiveWeddingTouched(field: string | undefined): void {
    const form = this.weddingForm;
    switch (field) {
      case 'coupleNames':
        form.controls.partner1Name.markAsTouched();
        form.controls.partner2Name.markAsTouched();
        break;
      case 'whoPrepares':
        form.controls.whoPrepares.markAsTouched();
        form.controls.preparerRelation.markAsTouched();
        break;
      case 'partnerAbout':
        form.controls.partner1About.markAsTouched();
        form.controls.partner2About.markAsTouched();
        break;
      case 'howMet':
        form.controls.howMet.markAsTouched();
        break;
      case 'lifeTogether':
        form.controls.lifeTogether.markAsTouched();
        form.controls.nicknames.markAsTouched();
        form.controls.petDetails.markAsTouched();
        break;
      case 'vibe':
        form.controls.vibe.markAsTouched();
        form.controls.customVibe.markAsTouched();
        break;
      case 'mustInclude':
        form.controls.mustInclude.markAsTouched();
        form.controls.proposalStory.markAsTouched();
        form.controls.memorableMoment.markAsTouched();
        break;
      case 'weddingNotes':
        form.controls.additionalNotes.markAsTouched();
        break;
      case 'eventDate':
        this.projectDetailsForm.controls.eventDate.markAsTouched();
        break;
      default:
        break;
    }
  }

  private markActiveExtrasTouched(): void {
    const field = this.activeScreen().field;
    const form = this.projectDetailsForm;
    if (field === 'who') {
      form.controls.age.markAsTouched();
      form.controls.relationship.markAsTouched();
      form.controls.occupation.markAsTouched();
    } else if (field === 'how') {
      form.controls.characterTraits.markAsTouched();
      form.controls.hobbies.markAsTouched();
    } else if (field === 'notes') {
      form.controls.additionalNotes.markAsTouched();
    }
  }

  private markActiveSongTouched(): void {
    const field = this.activeScreen().field;
    if (field === 'existingSongName') {
      this.songForm.controls.existingSongName.markAsTouched();
      return;
    }
    if (field === 'existingSongLink') {
      this.songForm.controls.existingSongLink.markAsTouched();
      return;
    }
    if (field === 'vibe') {
      this.weddingForm.controls.vibe.markAsTouched();
      if (this.weddingForm.controls.vibe.value === 'other') {
        this.weddingForm.controls.customVibe.markAsTouched();
      }
      return;
    }
    if (field === 'styles') {
      this.songForm.controls.style.markAsTouched();
      if (this.isOtherStyleOnly()) this.songForm.controls.customStyle.markAsTouched();
      return;
    }
    if (field === 'vocalist') this.songForm.controls.vocalist.markAsTouched();
    if (field === 'length') this.songForm.controls.length.markAsTouched();
  }

  /** Product-aware UI string: prefers `.song` / `.full` / `.video` variants when present. */
  productMsg(base: UiMessageKey): string {
    const product = this.mainProduct();
    const suffix =
      product === 'song_only'
        ? 'song'
        : product === 'video_new_song'
          ? 'full'
          : product === 'video_existing_song'
            ? 'video'
            : null;
    if (suffix) {
      const key = `${base}.${suffix}`;
      if (Object.prototype.hasOwnProperty.call(UI_MESSAGES, key)) {
        return this.i18n.t(key as UiMessageKey);
      }
    }
    return this.i18n.t(base);
  }

  private focusBlockingScreen(): void {
    const stepId = this.currentStep()?.id;
    if (stepId === 'details') {
      if (this.isWeddingsMode()) {
        const screens = this.currentScreens();
        const index = screens.findIndex((screen) => !this.isActiveWeddingScreenReady(screen.field));
        if (index >= 0) this.subStepIndex.set(index);
        return;
      }
      const form = this.projectDetailsForm;
      if (!this.isOccasionSelectionValid() || this.isWeddingOccasion()) this.subStepIndex.set(0);
      else if (form.controls.personName.invalid) this.subStepIndex.set(1);
      else if (form.controls.story.invalid) this.subStepIndex.set(2);
      else if (form.controls.eventDate.invalid) this.subStepIndex.set(3);
      return;
    }
    if (stepId === 'song' && this.requiresExistingSongRights()) {
      const value = this.songValue();
      this.subStepIndex.set(value.existingSongName.trim().length === 0 ? 0 : 1);
      return;
    }
    if (stepId === 'song' && this.includesNewSong()) {
      const value = this.songValue();
      const styles = parseSongStyles(value.style);
      const vocalist = value.vocalist;
      const stylesMissing =
        styles.length === 0 ||
        (styles.length === 1 && styles[0] === 'אחר' && value.customStyle.trim().length === 0);
      const voiceMissing = !isVocalistId(vocalist);
      if (stylesMissing) this.subStepIndex.set(0);
      else if (voiceMissing) this.subStepIndex.set(1);
      else if (!value.length) this.subStepIndex.set(2);
      else this.subStepIndex.set(3);
    }
  }

  private clearStepErrors(stepId: ConfiguratorStepId | undefined): void {
    switch (stepId) {
      case 'song':
        this.songForm.markAsUntouched();
        break;
      case 'video':
        this.videoForm.markAsUntouched();
        break;
      case 'details':
      case 'extras':
        this.projectDetailsForm.markAsUntouched();
        break;
      case 'contact':
        this.contactForm.markAsUntouched();
        this.submitError.set(null);
        break;
      default:
        break;
    }
    this.formRevision.update((value) => value + 1);
  }

  noteConfiguratorEntry(source: string, resumed = false): void {
    if (this.configuratorEntered) return;
    this.configuratorEntered = true;
    this.analytics.track('configurator_entry', {
      source,
      resumed,
      experience: this.experienceMode(),
      product_id: this.mainProduct() ?? 'unset',
      page_section: 'configurator',
    });
    this.noteStepView();
  }

  noteValidationFailed(): void {
    const now = Date.now();
    if (now - this.lastValidationAt < 400) return;
    this.lastValidationAt = now;
    this.noteConfiguratorEntry('step_continue', false);
    this.analytics.track('configurator_validation_failed', this.funnelParams());
  }

  private funnelPosition(): { step_id: ConfiguratorStepId | 'product'; screen_field: string; step_index: number } {
    const step = this.currentStep()?.id ?? 'product';
    return {
      step_id: step,
      screen_field: screenFieldId(step, this.activeScreen().field),
      step_index: this.currentStepIndex(),
    };
  }

  private funnelParams(extra: Record<string, string | number | boolean> = {}): Record<string, string | number | boolean> {
    return {
      experience: this.experienceMode(),
      product_id: this.mainProduct() ?? 'unset',
      page_section: 'configurator',
      ...this.funnelPosition(),
      ...extra,
    };
  }

  private directionParams(from: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
    const to = this.funnelPosition();
    return {
      from_step: String(from['step_id'] ?? ''),
      from_screen: String(from['screen_field'] ?? ''),
      to_step: to.step_id,
      to_screen: to.screen_field,
    };
  }

  private noteStepView(): void {
    const position = this.funnelPosition();
    const key = `${position.step_id}:${position.screen_field}:${position.step_index}`;
    if (key === this.lastStepViewKey) return;
    this.lastStepViewKey = key;
    this.analytics.track('configurator_step_view', this.funnelParams());
  }

  private buildInquiryPayload(): InquiryPayload {
    const mainProduct = this.mainProduct();
    if (!mainProduct) throw new Error('Main product must be selected before submitting.');

    const appliedCoupon = this.appliedCouponCode();
    const song = this.songValue();
    const video = this.videoValue();
    const details = this.projectDetailsValue();
    const contact = this.contactValue();
    const inquiryFolderId = this.includesVideo() ? this.resolveInquiryFolderIdForSubmit() : undefined;

    const payload: InquiryPayload = {
      contact: {
        name: contact.name.trim(),
        phone: contact.phone.trim(),
        email: contact.email.trim(),
        message: undefinedIfEmpty(contact.message),
      },
      mainProduct,
      addons: this.addons(),
      projectDetails: this.isWeddingsMode()
        ? (() => {
            const mapped = mapWeddingFormToProjectDetails(this.weddingValue(), this.i18n.locale());
            return {
              personName: mapped.personName,
              occasion: mapped.occasion,
              eventDate: undefinedIfEmpty(details.eventDate.trim()),
              relationship: mapped.relationship,
              characterTraits: mapped.characterTraits,
              hobbies: mapped.hobbies,
              peopleToMention: mapped.peopleToMention,
              desiredAtmosphere: mapped.desiredAtmosphere,
              story: mapped.story,
              additionalNotes: mapped.additionalNotes,
              finalNotes: undefinedIfEmpty(details.finalNotes),
            };
          })()
        : {
            personName: details.personName.trim(),
            occasion: resolveOccasionLabel(details.occasionId, details.customOccasion),
            eventDate: undefinedIfEmpty(details.eventDate.trim()),
            age: undefinedIfEmpty(details.age),
            relationship: undefinedIfEmpty(details.relationship),
            characterTraits: undefinedIfEmpty(details.characterTraits),
            hobbies: undefinedIfEmpty(details.hobbies),
            occupation: undefinedIfEmpty(details.occupation),
            peopleToMention: undefinedIfEmpty(details.peopleToMention),
            desiredAtmosphere: undefinedIfEmpty(details.desiredAtmosphere),
            story: details.story.trim(),
            additionalNotes: undefinedIfEmpty(details.additionalNotes),
            finalNotes: undefinedIfEmpty(details.finalNotes),
          },
      uploadedFiles: this.includesVideo()
        ? this.uploadedFiles()
            .filter((file) => file.status === 'complete')
            .map((file) => this.toUploadedFilePayload(file))
        : [],
      ...(inquiryFolderId ? { inquiryFolderId } : {}),
      inquiryReferenceId: this.inquiryReferenceId(),
      consents: {
        mediaRights: true,
        contactPermission: true,
        termsAccepted: true,
        musicRights: this.requiresExistingSongRights() ? true : undefined,
      },
      clientPricePreview: { total: this.priceBreakdown()?.total ?? 0 },
      ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
      ...(this.submitPage
        ? { attribution: this.analytics.leadRecord(this.submitPage.page_path) }
        : {}),
    };

    if (this.includesNewSong() || this.requiresExistingSongRights()) {
      const styles = parseSongStyles(song.style);
      payload.song = {
        style: undefinedIfEmpty(song.style),
        customStyle: styles.includes('אחר') ? undefinedIfEmpty(song.customStyle) : undefined,
        vocalist: isVocalistId(song.vocalist) ? song.vocalist : undefined,
        mood: undefinedIfEmpty(song.mood),
        length: undefinedIfEmpty(song.length),
        namesToInclude: splitToList(song.namesToInclude),
        importantWords: splitToList(song.importantWords),
        excludedTopics: splitToList(song.excludedTopics),
        additionalNotes: undefinedIfEmpty(song.additionalNotes),
        ...(this.requiresExistingSongRights()
          ? {
              existingSongName: undefinedIfEmpty(song.existingSongName),
              existingSongLink: undefinedIfEmpty(normalizeExistingSongLink(song.existingSongLink)),
            }
          : {}),
      };
    }

    if (this.includesVideo()) {
      const hasSubtitles = video.subtitles === 'selected' || video.subtitles === 'full';
      const revisionNotes = undefinedIfEmpty(video.revisionNotes);
      payload.video = {
        source: DEFAULT_VIDEO_SOURCE,
        length: video.length,
        format: video.format,
        subtitles: video.subtitles,
        ...(hasSubtitles
          ? {
              subtitlesKaraoke: Boolean(video.subtitlesKaraoke),
              subtitlesColor: normalizeHexColor(video.subtitlesColor, DEFAULT_SUBTITLES_COLOR),
              ...(video.subtitlesKaraoke
                ? {
                    subtitlesKaraokeHighlightMode:
                      video.subtitlesKaraokeHighlightMode === 'surround' ? 'surround' : 'word',
                    subtitlesHighlightColor: normalizeHexColor(
                      video.subtitlesHighlightColor,
                      DEFAULT_SUBTITLES_HIGHLIGHT_COLOR,
                    ),
                  }
                : {}),
            }
          : {}),
        ...(revisionNotes ? { revisionNotes } : {}),
      };
    }

    return payload;
  }

  async submit(): Promise<void> {
    if (this.isSubmitting() || this.submitResult()) return;
    this.submitPage = this.analytics.capturePage('configurator');
    const productId = this.mainProduct();
    this.noteConfiguratorEntry('submit', false);
    this.analytics.track(
      'configurator_submit_attempt',
      {
        experience: this.experienceMode(),
        product_id: productId ?? 'unset',
        page_section: 'configurator',
      },
      { page: this.submitPage },
    );
    this.isSubmitting.set(true);
    this.submitError.set(null);

    const requiresUploads = this.requiresUploadStep();
    const pendingUploadCountBeforePrepare = requiresUploads
      ? this.uploadedFiles().filter(
          (file) => (file.type === 'image' || file.type === 'video') && file.status === 'pending',
        ).length
      : 0;
    this.submitPhase.set(pendingUploadCountBeforePrepare > 0 ? 'uploading' : 'sending');
    this.submitUploadProgress.set(null);

    try {
      if (!requiresUploads) {
        this.clearStoredUploads();
      }

      const contactName = this.getContactNameForUpload();
      const inquiryReferenceId = this.inquiryReferenceId() || generateInquiryReferenceId();
      this.inquiryReferenceId.set(inquiryReferenceId);

      if (requiresUploads) {
        this.prepareUploadSessionForSubmit(contactName, inquiryReferenceId);

        const pendingUploadCount = this.uploadedFiles().filter(
          (file) => (file.type === 'image' || file.type === 'video') && file.status === 'pending',
        ).length;
        if (pendingUploadCount > 0) {
          this.submitPhase.set('uploading');
          await this.uploadPendingFiles(contactName, inquiryReferenceId);
        }
      }

      this.submitPhase.set('sending');
      this.submitUploadProgress.set(null);

      const payload = this.buildInquiryPayload();
      const response = await firstValueFrom(this.inquiryApi.submitInquiry(payload));
      this.submitResult.set({
        inquiryId: response.data.inquiryId,
        priceBreakdown: response.data.priceBreakdown,
      });
      if (productId) {
        this.analytics.track(
          'generate_lead',
          {
            experience: this.experienceMode(),
            product_id: productId,
            value: response.data.priceBreakdown.total,
            currency: 'ILS',
            has_video: PRODUCT_INCLUDES_VIDEO[productId],
            coupon_applied: Boolean(this.appliedCouponCode()),
            page_section: 'configurator',
          },
          { page: this.submitPage, eventId: response.data.inquiryId, section: 'configurator' },
        );
      }
      this.revokeUploadedFilePreviewUrls();
      clearConfiguratorState();
    } catch (error) {
      this.submitError.set(this.userErrorMessage(error, 'config.submit.failed'));
      this.analytics.track(
        'lead_submit_failed',
        {
          experience: this.experienceMode(),
          product_id: productId ?? 'unset',
          phase: this.submitPhase() ?? 'sending',
          page_section: 'configurator',
        },
        { page: this.submitPage ?? undefined, section: 'configurator' },
      );
    } finally {
      this.isSubmitting.set(false);
      this.submitPhase.set(null);
      this.submitUploadProgress.set(null);
    }
  }

  private prepareUploadSessionForSubmit(contactName: string, inquiryReferenceId: string): void {
    if (isLegacyInquiryFolderId(this.inquiryFolderId())) {
      this.inquiryFolderId.set('');
    }

    const completeFiles = this.uploadedFiles().filter(
      (file) => (file.type === 'image' || file.type === 'video') && file.status === 'complete' && file.storageKey,
    );
    const folderCounts = new Map<string, number>();
    for (const file of completeFiles) {
      const folderId = extractInquiryFolderId(file.storageKey);
      if (!folderId || isLegacyInquiryFolderId(folderId)) continue;
      folderCounts.set(folderId, (folderCounts.get(folderId) ?? 0) + 1);
    }

    const usableFolders = [...folderCounts.entries()]
      .filter(([folderId]) => inquiryFolderMatchesName(folderId, contactName))
      .sort((left, right) => right[1] - left[1]);

    const canonicalFolderId = usableFolders[0]?.[0] ?? this.uploadFolderIdForRequest();
    const reservedFolderId =
      canonicalFolderId && inquiryFolderMatchesName(canonicalFolderId, contactName)
        ? canonicalFolderId
        : buildInquiryFolderId(contactName, inquiryReferenceId);

    this.inquiryFolderId.set(reservedFolderId);
    this.persistState();

    if (usableFolders.length <= 1) {
      return;
    }

    this.uploadedFiles.update((files) =>
      files.map((file) => {
        if ((file.type !== 'image' && file.type !== 'video') || file.status !== 'complete' || !file.storageKey) {
          return file;
        }

        const folderId = extractInquiryFolderId(file.storageKey);
        if (folderId === reservedFolderId) {
          return file;
        }

        return {
          ...file,
          status: 'pending',
        };
      }),
    );
  }

  private async uploadPendingFiles(contactName: string, inquiryReferenceId: string): Promise<void> {
    const pendingFiles = this.uploadedFiles().filter(
      (file) => (file.type === 'image' || file.type === 'video') && file.status === 'pending',
    );
    const total = pendingFiles.length;

    this.submitPhase.set('uploading');
    this.submitUploadProgress.set({ completed: 0, total });
    const imageCount = this.uploadImageCount();
    const videoCount = this.uploadVideoCount();

    if (this.requiresUploadStep() && imageCount > this.maximumAllowedImages()) {
      throw new UserFacingError(this.uploadLimitExceededLabelHe().replace('\n', ' '));
    }

    if (this.requiresUploadStep() && imageCount < this.minimumRequiredImages()) {
      throw new UserFacingError(this.uploadProgressLabelHe().replace('\n', ' '));
    }

    if (this.requiresUploadStep() && videoCount > this.maximumAllowedVideos()) {
      throw new UserFacingError(this.uploadVideoLimitExceededLabelHe().replace('\n', ' '));
    }

    const concurrency = typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches ? 2 : 3;
    let nextIndex = 0;
    let completed = 0;
    let firstError: Error | null = null;

    const workers = Array.from({ length: Math.min(concurrency, pendingFiles.length) }, async () => {
      while (!firstError) {
        const index = nextIndex++;
        if (index >= pendingFiles.length) return;

        const reference = pendingFiles[index]!;
        try {
          await this.uploadOnePendingFile(reference, contactName, inquiryReferenceId);
          completed += 1;
          this.submitUploadProgress.set({ completed, total });
        } catch (error) {
          firstError =
            error instanceof Error
              ? error
              : new UserFacingError(this.userErrorMessage(error, 'config.submit.uploadFailed'));
        }
      }
    });

    await Promise.all(workers);

    if (firstError) {
      throw firstError;
    }

    if (total > 0) {
      this.submitUploadProgress.set({ completed: total, total });
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
    }
  }

  private async resolveLocalUploadFile(reference: UploadedFileReference): Promise<File | null> {
    if (reference.file && reference.file.size > 0) {
      return reference.file;
    }

    const latest = this.uploadedFiles().find((file) => file.id === reference.id);
    if (latest?.file && latest.file.size > 0) {
      return latest.file;
    }

    try {
      return await getUploadFile(reference.id);
    } catch {
      return null;
    }
  }

  private async uploadOnePendingFile(
    reference: UploadedFileReference,
    contactName: string,
    inquiryReferenceId: string,
  ): Promise<void> {
    const original = await this.resolveLocalUploadFile(reference);
    if (!original) {
      this.updateUploadedFile(reference.id, {
        status: 'error',
        errorMessageHe: reference.type === 'video' ? 'הסרטון לא נמצא במכשיר. נא להעלות אותו שוב.' : 'התמונה לא נמצאה במכשיר. נא להעלות אותה שוב.',
      });
      throw new UserFacingError(this.i18n.t('upload.error.localFilesMissing'));
    }

    this.updateUploadedFile(reference.id, { status: 'uploading', file: original });

    try {
      const fileToUpload = reference.type === 'image' ? await compressImageForUpload(original) : original;
      const result = await this.uploadApi.registerFile(
        fileToUpload,
        reference.type,
        contactName,
        inquiryReferenceId,
        this.uploadFolderIdForRequest(),
      );
      const folderId = extractInquiryFolderId(result.storageKey);
      if (folderId) {
        this.inquiryFolderId.set(folderId);
      }
      this.updateUploadedFile(reference.id, {
        status: 'complete',
        storageKey: result.storageKey,
        file: original,
        errorMessageHe: undefined,
      });
    } catch (error) {
      const message = this.userErrorMessage(error, 'config.submit.uploadFailed');
      this.updateUploadedFile(reference.id, {
        status: 'pending',
        file: original,
        errorMessageHe: undefined,
      });
      throw new UserFacingError(message);
    }
  }

  /**
   * Customer-facing message for a failure: already-localized errors pass through,
   * raw network/HTTP failures are mapped by `toHebrewUserError`, anything else gets
   * the localized fallback for the active language.
   */
  private userErrorMessage(error: unknown, fallbackKey: UiMessageKey): string {
    if (error instanceof UserFacingError) return error.message;
    return toHebrewUserError(error, this.i18n.t(fallbackKey));
  }

  reset(): void {
    this.currentStepIndex.set(0);
    this.subStepIndex.set(0);
    this.mainProduct.set(null);
    this.addons.set([]);
    this.productPricingByProduct.set({});
    this.revokeUploadedFilePreviewUrls();
    this.uploadedFiles.set([]);
    this.inquiryFolderId.set('');
    this.inquiryReferenceId.set('');
    this.songForm.reset({
      style: '',
      customStyle: '',
      vocalist: '',
      mood: '',
      length: DEFAULT_LENGTH_ID,
      namesToInclude: '',
      importantWords: '',
      excludedTopics: '',
      additionalNotes: '',
      existingSongName: '',
      existingSongLink: '',
    });
    this.videoForm.reset({
      source: DEFAULT_VIDEO_SOURCE,
      length: DEFAULT_LENGTH_ID,
      format: DEFAULT_VIDEO_FORMAT,
      subtitles: 'none',
      subtitlesKaraoke: false,
      subtitlesKaraokeHighlightMode: 'word',
      subtitlesColor: DEFAULT_SUBTITLES_COLOR,
      subtitlesHighlightColor: DEFAULT_SUBTITLES_HIGHLIGHT_COLOR,
      revisionNotes: '',
    });
    this.projectDetailsForm.reset({
      personName: '',
      occasionId: this.isWeddingsMode() ? 'wedding' : '',
      customOccasion: '',
      eventDate: '',
      age: '',
      relationship: '',
      characterTraits: '',
      hobbies: '',
      occupation: '',
      peopleToMention: '',
      desiredAtmosphere: '',
      story: '',
      additionalNotes: '',
      finalNotes: '',
    });
    this.weddingForm.reset({
      partner1Name: '',
      partner2Name: '',
      whoPrepares: '',
      preparerRelation: '',
      partner1About: '',
      partner2About: '',
      howMet: '',
      lifeTogether: '',
      hasNicknames: false,
      nicknames: '',
      hasPet: false,
      petDetails: '',
      vibe: '',
      customVibe: '',
      mustInclude: '',
      proposalStory: '',
      memorableMoment: '',
      additionalNotes: '',
    });
    this.contactForm.reset({
      name: '',
      phone: '',
      email: '',
      message: '',
      couponCode: '',
      mediaRightsConsent: false,
      contactPermissionConsent: false,
      termsConsent: false,
    });
    this.appliedCouponCode.set(null);
    this.couponApplyError.set(false);
    this.submitError.set(null);
    this.submitResult.set(null);
    this.submitPhase.set(null);
    this.submitUploadProgress.set(null);
    clearConfiguratorState(this.experienceMode());
  }

  private syncWeddingDetailsIntoProjectForm(): void {
    const mapped = mapWeddingFormToProjectDetails(this.weddingValue(), this.i18n.locale());
    const coupleName =
      mapped.personName ||
      composeWeddingCoupleName(
        this.weddingForm.controls.partner1Name.value,
        this.weddingForm.controls.partner2Name.value,
      );
    this.projectDetailsForm.patchValue(
      {
        personName: coupleName,
        occasionId: 'wedding',
        customOccasion: '',
        relationship: mapped.relationship ?? '',
        characterTraits: mapped.characterTraits ?? '',
        hobbies: mapped.hobbies ?? '',
        peopleToMention: mapped.peopleToMention ?? '',
        desiredAtmosphere: mapped.desiredAtmosphere ?? '',
        story: mapped.story,
        additionalNotes: mapped.additionalNotes ?? '',
      },
      { emitEvent: false },
    );
  }

  private persistState(): void {
    if (this.submitResult()) return;

    const state: PersistedConfiguratorState = {
      currentStepIndex: this.currentStepIndex(),
      subStepIndex: this.subStepIndex(),
      mainProduct: this.mainProduct(),
      addons: this.addons(),
      productPricingByProduct: this.productPricingByProduct(),
      inquiryFolderId: this.includesVideo() ? this.inquiryFolderId() : '',
      inquiryReferenceId: this.includesVideo() ? this.inquiryReferenceId() : '',
      songForm: this.songForm.getRawValue() as Record<string, string>,
      videoForm: this.videoForm.getRawValue(),
      projectDetailsForm: this.projectDetailsForm.getRawValue(),
      weddingForm: this.weddingForm.getRawValue() as Record<string, string | boolean>,
      contactForm: this.contactForm.getRawValue(),
      appliedCouponCode: this.appliedCouponCode(),
      uploadedFiles: this.includesVideo()
        ? this.uploadedFiles().map((file) => ({
            id: file.id,
            type: file.type,
            name: file.name,
            storageKey: file.storageKey,
            status: file.status,
            sizeBytes: file.sizeBytes,
            errorMessageHe: file.errorMessageHe,
            durationSeconds: file.durationSeconds,
            note: file.note,
            sortOrder: file.sortOrder ?? null,
          }))
        : [],
    };
    saveConfiguratorState(state, this.experienceMode());
  }

  private ensureSongLengthDefault(): void {
    const next = resolveSongLength(this.songForm.controls.length.value, this.mainProduct());
    if (this.songForm.controls.length.value !== next) {
      this.songForm.controls.length.setValue(next, { emitEvent: false });
    }
    if (this.mainProduct() === 'video_new_song') {
      this.videoForm.controls.length.setValue(normalizeLengthId(next) || DEFAULT_LENGTH_ID, { emitEvent: false });
    }
  }

  private applyPersistedFormState(saved: PersistedConfiguratorState): void {
    if (saved.mainProduct) this.mainProduct.set(saved.mainProduct);
    this.addons.set(
      saved.mainProduct
        ? filterAddonsForProduct(saved.addons ?? [], saved.mainProduct)
        : (saved.addons ?? []).filter((id) => isSelectableAddon(id)),
    );
    this.currentStepIndex.set(saved.currentStepIndex ?? 0);
    this.songForm.patchValue(saved.songForm ?? {}, { emitEvent: false });
    this.songForm.controls.length.setValue(
      resolveSongLength(saved.songForm?.['length'], saved.mainProduct ?? null),
      { emitEvent: false },
    );
    const savedVideoForm = { ...(saved.videoForm ?? {}) };
    if (savedVideoForm.source !== DEFAULT_VIDEO_SOURCE) {
      savedVideoForm.source = DEFAULT_VIDEO_SOURCE;
    }
    savedVideoForm.length = resolveVideoLength(savedVideoForm.length);
    savedVideoForm.format = normalizeVideoFormatId(savedVideoForm.format);
    savedVideoForm.subtitlesColor = normalizeHexColor(
      savedVideoForm.subtitlesColor,
      DEFAULT_SUBTITLES_COLOR,
    );
    savedVideoForm.subtitlesHighlightColor = normalizeHexColor(
      savedVideoForm.subtitlesHighlightColor,
      DEFAULT_SUBTITLES_HIGHLIGHT_COLOR,
    );
    savedVideoForm.subtitlesKaraoke = Boolean(savedVideoForm.subtitlesKaraoke);
    savedVideoForm.subtitlesKaraokeHighlightMode =
      savedVideoForm.subtitlesKaraokeHighlightMode === 'surround' ? 'surround' : 'word';
    this.videoForm.patchValue(savedVideoForm as typeof this.videoForm.value, { emitEvent: false });
    this.projectDetailsForm.patchValue(saved.projectDetailsForm ?? {}, { emitEvent: false });
    this.restoreOccasionSelection(saved.projectDetailsForm ?? {});
    if (saved.weddingForm) {
      const weddingSaved = { ...saved.weddingForm };
      // Legacy "continue without" chip — empty selection is now skippable.
      if (weddingSaved['mustInclude'] === 'none') {
        weddingSaved['mustInclude'] = '';
      }
      this.weddingForm.patchValue(weddingSaved as typeof this.weddingForm.value, {
        emitEvent: false,
      });
    }
    if (this.isWeddingsMode()) {
      this.projectDetailsForm.patchValue({ occasionId: 'wedding' }, { emitEvent: false });
    }
    this.contactForm.patchValue(saved.contactForm ?? {}, { emitEvent: false });
    const savedCoupon = normalizeCouponCode(String(saved.contactForm?.['couponCode'] ?? ''));
    const hasSavedAppliedCoupon = Object.prototype.hasOwnProperty.call(saved, 'appliedCouponCode');
    this.appliedCouponCode.set(
      hasSavedAppliedCoupon
        ? (resolveCoupon(saved.appliedCouponCode)?.code ?? null)
        : (resolveCoupon(savedCoupon)?.code ?? null),
    );
    this.couponApplyError.set(false);
    this.formRevision.update((value) => value + 1);
    const screenCount = screensForStep(
      this.currentStep()?.id,
      this.mainProduct(),
      this.experienceMode(),
    ).length;
    const savedSubStep = saved.subStepIndex ?? 0;
    this.subStepIndex.set(screenCount > 0 ? Math.min(Math.max(0, savedSubStep), screenCount - 1) : 0);
  }

  private async restoreUploadedFilesFromStore(
    savedFiles: PersistedConfiguratorState['uploadedFiles'],
  ): Promise<void> {
    const restored: UploadedFileReference[] = [];

    for (const meta of savedFiles) {
      if (meta.type !== 'image' && meta.type !== 'video') continue;

      const file = await getUploadFile(meta.id).catch(() => null);
      const isComplete = meta.status === 'complete' && Boolean(meta.storageKey);

      if (!file && !isComplete) continue;

      restored.push({
        id: meta.id,
        type: meta.type,
        name: meta.name,
        sizeBytes: meta.sizeBytes,
        storageKey: isComplete ? meta.storageKey : '',
        url: isComplete ? meta.url : undefined,
        status: isComplete ? 'complete' : 'pending',
        file: file ?? undefined,
        previewUrl: file ? URL.createObjectURL(file) : undefined,
        durationSeconds: meta.durationSeconds,
        note: meta.note,
        sortOrder: meta.sortOrder ?? null,
      });
    }

    this.uploadedFiles.set(renumberOrderedUploads(restored));
    this.persistState();
  }

  private async clearPersistedUploadFiles(
    savedFiles: PersistedConfiguratorState['uploadedFiles'],
  ): Promise<void> {
    await Promise.all(savedFiles.map((file) => deleteUploadFile(file.id)));
  }

  private clearStoredUploads(): void {
    this.revokeUploadedFilePreviewUrls();
    const files = this.uploadedFiles();
    this.uploadedFiles.set([]);
    this.inquiryFolderId.set('');
    void Promise.all(files.map((file) => deleteUploadFile(file.id)));
    this.persistState();
  }

  private revokeUploadedFilePreviewUrls(): void {
    this.uploadedFiles().forEach((file) => this.revokeUploadedFileUrls(file));
  }

  private revokeUploadedFileUrls(file: UploadedFileReference): void {
    this.revokeBlobUrl(file.previewUrl);
    this.revokeBlobUrl(file.lightboxPreviewUrl);
  }

  private revokeReplacedBlobUrl(current?: string, next?: string): void {
    if (!current || current === next) return;
    this.revokeBlobUrl(current);
  }

  private revokeBlobUrl(url?: string): void {
    if (url?.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  generateFileId(): string {
    return generateClientId('file');
  }
}
