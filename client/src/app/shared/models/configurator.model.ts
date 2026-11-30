import type { AddonId, MainProductId, SubtitlesId, VideoFormatId, VideoLengthId, VideoSourceId, VocalistId } from './pricing.model';
import type { UploadedFileReference } from './upload.model';

export interface SongConfiguration {
  style?: string;
  customStyle?: string;
  vocalist?: VocalistId;
  mood?: string;
  length?: string;
  namesToInclude?: string;
  importantWords?: string;
  excludedTopics?: string;
  additionalNotes?: string;
  existingSongName?: string;
  existingSongLink?: string;
}

export interface VideoConfiguration {
  source?: VideoSourceId;
  length?: VideoLengthId;
  format?: VideoFormatId;
  subtitles?: SubtitlesId;
  subtitlesKaraoke?: boolean;
  subtitlesKaraokeHighlightMode?: 'word' | 'surround';
  subtitlesColor?: string;
  subtitlesHighlightColor?: string;
  revisionNotes?: string;
}

export interface ProjectDetails {
  personName: string;
  occasion: string;
  eventDate?: string;
  age?: string;
  relationship?: string;
  characterTraits?: string;
  hobbies?: string;
  occupation?: string;
  peopleToMention?: string;
  desiredAtmosphere?: string;
  story: string;
  additionalNotes?: string;
}

export interface ContactDetails {
  name: string;
  phone: string;
  email?: string;
  message?: string;
}

export interface ConsentState {
  mediaRights: boolean;
  contactPermission: boolean;
  musicRights?: boolean;
}

export interface ConfiguratorSnapshot {
  mainProduct: MainProductId | null;
  song: SongConfiguration;
  video: VideoConfiguration;
  addons: AddonId[];
  projectDetails: ProjectDetails;
  uploadedFiles: UploadedFileReference[];
  contact: ContactDetails;
  consents: ConsentState;
}
