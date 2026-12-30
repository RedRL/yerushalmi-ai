import { Injectable, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { LocaleService } from '../i18n/locale.service';
import type { UiMessageKey } from '../i18n/messages';
import { navigationPath, pageNameFromPath } from './analytics-sanitize';

const TITLE_KEYS: Record<string, UiMessageKey> = {
  clips: 'pageTitle.clips',
  weddings: 'pageTitle.weddings',
  clips_terms: 'pageTitle.terms',
  weddings_terms: 'pageTitle.terms',
  clips_privacy: 'pageTitle.privacy',
  weddings_privacy: 'pageTitle.privacy',
  clips_projects: 'pageTitle.projects',
  weddings_projects: 'pageTitle.projects',
  other: 'pageTitle.clips',
};

/** Replaces Angular's route-title strategy so localized titles are not overwritten. */
@Injectable()
export class PageTitleService extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly locale = inject(LocaleService);
  private lastUrl = '/clips';

  constructor() {
    super();
    effect(() => {
      this.locale.locale();
      this.apply(this.lastUrl);
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.lastUrl = snapshot.url;
    this.apply(snapshot.url);
  }

  apply(url = this.lastUrl): void {
    const name = pageNameFromPath(navigationPath(url));
    this.title.setTitle(this.locale.t(TITLE_KEYS[name] ?? 'pageTitle.clips'));
  }
}
