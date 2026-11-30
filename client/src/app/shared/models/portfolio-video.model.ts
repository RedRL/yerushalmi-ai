export type PortfolioItemKind = 'video' | 'song';

export type PortfolioCategoryId = 'birthday_photos' | 'ai_generated' | 'real_footage' | 'songs';

export interface PortfolioCategory {
  id: PortfolioCategoryId;
  titleHe: string;
  titleEn: string;
  descriptionHe: string;
  descriptionEn: string;
}

export interface PortfolioVideo {
  id: string;
  titleHe: string;
  titleEn: string;
  categoryId: PortfolioCategoryId;
  kind?: PortfolioItemKind;
  /** Short genre/style tags shown on the card. */
  tagsHe: readonly string[];
  tagsEn: readonly string[];
  /** Words or phrases that had to appear in the lyrics (Hebrew locale). */
  requiredWordsHe?: readonly string[];
  /** Words or phrases that had to appear in the lyrics (English locale). Falls back to `requiredWordsHe`. */
  requiredWordsEn?: readonly string[];
  /** Overrides the category badge label on the card when set. */
  categoryLabelHe?: string;
  categoryLabelEn?: string;
  /** Package type shown above example videos (e.g. "החוויה המלאה"). */
  packageLabelHe?: string;
  packageLabelEn?: string;
  /** Overrides the category description on the card when set. */
  descriptionHe?: string;
  descriptionEn?: string;
  youtubeUrl?: string;
  youtubeId?: string;
  /** Optional English-locale YouTube id (falls back to `youtubeId`). */
  youtubeIdEn?: string;
  /** Local or hosted audio file. When set, songs play in a native player instead of YouTube. */
  audioUrl?: string;
}

/** Resolve the YouTube id for the active locale (EN override when present). */
export function youtubeIdFor(video: PortfolioVideo, english: boolean): string | undefined {
  if (english && video.youtubeIdEn) return video.youtubeIdEn;
  return video.youtubeId;
}
