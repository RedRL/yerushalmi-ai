import type { MainProductId } from '../../../shared/models/pricing.model';
import type { ExperienceMode } from '../experience/experience-mode';
import type { ConfiguratorStepId } from '../configurator.model';

export type StoryField = 'personName' | 'occasion' | 'story' | 'eventDate';
export type SongField =
  | 'styles'
  | 'vocalist'
  | 'length'
  | 'optional'
  | 'vibe'
  | 'existingSongName'
  | 'existingSongLink';
export type VideoField = 'length' | 'format' | 'subtitles' | 'notes';
export type ExtrasField = 'who' | 'how' | 'notes';
export type WeddingField =
  | 'weddingIntro'
  | 'coupleNames'
  | 'whoPrepares'
  | 'partnerAbout'
  | 'howMet'
  | 'lifeTogether'
  | 'vibe'
  | 'mustInclude'
  | 'weddingNotes'
  | 'eventDate';
export type UploadField = 'uploadIntro' | 'uploadOrganize';

export type FlowField = StoryField | SongField | VideoField | ExtrasField | WeddingField | UploadField;

export interface FlowScreen {
  field?: FlowField;
  skippable: boolean;
}

const STORY_SCREENS: readonly FlowScreen[] = [
  { field: 'occasion', skippable: false },
  { field: 'personName', skippable: false },
  { field: 'story', skippable: false },
  { field: 'eventDate', skippable: false },
];

const WEDDING_STORY_SCREENS: readonly FlowScreen[] = [
  { field: 'weddingIntro', skippable: false },
  { field: 'coupleNames', skippable: false },
  { field: 'whoPrepares', skippable: false },
  { field: 'partnerAbout', skippable: false },
  { field: 'howMet', skippable: false },
  { field: 'lifeTogether', skippable: false },
  { field: 'mustInclude', skippable: true },
  { field: 'weddingNotes', skippable: true },
  { field: 'eventDate', skippable: false },
];

const NEW_SONG_SCREENS: readonly FlowScreen[] = [
  { field: 'styles', skippable: false },
  { field: 'vocalist', skippable: false },
  { field: 'length', skippable: false },
  { field: 'optional', skippable: false },
];

const WEDDING_NEW_SONG_SCREENS: readonly FlowScreen[] = [
  { field: 'styles', skippable: false },
  { field: 'vocalist', skippable: false },
  { field: 'length', skippable: false },
  { field: 'vibe', skippable: false },
  { field: 'optional', skippable: false },
];

const EXISTING_SONG_SCREENS: readonly FlowScreen[] = [
  { field: 'existingSongName', skippable: false },
  { field: 'existingSongLink', skippable: false },
];

const WEDDING_EXISTING_SONG_SCREENS: readonly FlowScreen[] = [
  { field: 'existingSongName', skippable: false },
  { field: 'existingSongLink', skippable: false },
  { field: 'vibe', skippable: false },
];

const VIDEO_SCREENS: readonly FlowScreen[] = [
  { field: 'length', skippable: false },
  { field: 'format', skippable: false },
  { field: 'subtitles', skippable: false },
  { field: 'notes', skippable: true },
];

const FULL_EXPERIENCE_VIDEO_SCREENS: readonly FlowScreen[] = [
  { field: 'format', skippable: false },
  { field: 'subtitles', skippable: false },
  { field: 'notes', skippable: true },
];

const UPLOAD_SCREENS: readonly FlowScreen[] = [
  { field: 'uploadIntro', skippable: false },
  { skippable: false },
  { field: 'uploadOrganize', skippable: true },
];

const WEDDING_UPLOAD_SCREENS: readonly FlowScreen[] = [
  { field: 'uploadIntro', skippable: false },
  { skippable: false },
  { field: 'uploadOrganize', skippable: true },
];

export function isConfiguratorStepVisible(
  id: ConfiguratorStepId,
  product: MainProductId | null,
  mode: ExperienceMode,
): boolean {
  const includesVideo = product === 'video_existing_song' || product === 'video_new_song';
  switch (id) {
    case 'video':
    case 'upload':
      return includesVideo;
    case 'extras':
      return mode !== 'weddings';
    default:
      return true;
  }
}

/** Stable screen id. Translated labels and bare positions are not used as the key. */
export function screenFieldId(step: ConfiguratorStepId | undefined, field: string | undefined): string {
  if (field) return field;
  if (step === 'upload') return 'files';
  if (step === 'product') return 'product';
  if (step === 'summary') return 'summary';
  if (step === 'contact') return 'contact';
  return 'main';
}

export function screensForStep(
  step: ConfiguratorStepId | undefined,
  product: MainProductId | null,
  mode: ExperienceMode = 'clips',
): readonly FlowScreen[] {
  switch (step) {
    case 'details':
      return mode === 'weddings' ? WEDDING_STORY_SCREENS : STORY_SCREENS;
    case 'song':
      if (product === 'video_existing_song') {
        return mode === 'weddings' ? WEDDING_EXISTING_SONG_SCREENS : EXISTING_SONG_SCREENS;
      }
      if (product === 'song_only' || product === 'video_new_song') {
        return mode === 'weddings' ? WEDDING_NEW_SONG_SCREENS : NEW_SONG_SCREENS;
      }
      return [{ skippable: true }];
    case 'video':
      return product === 'video_new_song' ? FULL_EXPERIENCE_VIDEO_SCREENS : VIDEO_SCREENS;
    case 'extras':
      return [
        { field: 'who', skippable: false },
        { field: 'how', skippable: false },
        { field: 'notes', skippable: false },
      ];
    case 'upload':
      return mode === 'weddings' ? WEDDING_UPLOAD_SCREENS : UPLOAD_SCREENS;
    default:
      return [{ skippable: false }];
  }
}
