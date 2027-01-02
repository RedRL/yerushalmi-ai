import {
  creators,
  eventKind,
  questionnaireRules,
  songLanguages,
  type StoryKey,
} from '../../../../../server/src/journey/questions';
import { OCCASION_OPTIONS } from '../../core/config/occasion.config';
import {
  STYLE_TONES,
  VOICE_TONES,
  FORMAT_CAPTIONS,
} from '../configurator/experience/experience.config';
import {
  VIDEO_FORMAT_OPTIONS,
  DEFAULT_SUBTITLES_COLOR,
  DEFAULT_SUBTITLES_HIGHLIGHT_COLOR,
} from '../../core/config/pricing.config';
import { EventDate } from './date';
import { Component, ElementRef, HostListener, inject, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api, Limits, Product, validEmail, View } from './common';
import { StylePreviewPlayer } from '../configurator/experience/style-preview-player.service';
import { VideoFramePreviewComponent } from '../configurator/components/video-frame-preview/video-frame-preview.component';
import { localizedSongStyleLabel, SONG_STYLE_OPTIONS } from '../../core/config/pricing.config';
import { SubtitlesId, VideoFormatId, VocalistId } from '../../shared/models/pricing.model';
import { Photos } from './photos';
import { collectionToken } from './token';

interface Details {
  creator?: (typeof creators)[number];
  songLanguage?: (typeof songLanguages)[number];
  sceneIdeas?: string;
  relation?: string;
  customStyle?: string;
  date: string | null;
  people: string;
  personName?: string;
  partner1Name?: string;
  partner2Name?: string;
  pronunciation?: string;
  age?: string;
  yearsTogether?: string;
  about1?: string;
  about2?: string;
  passions?: string;
  occasionWhy?: string;
  howMet?: string;
  lifeTogether?: string;
  loveAbout?: string;
  familyCircle?: string;
  dreams?: string;
  dailyLife?: string;
  catchphrase?: string;
  thisYear?: string;
  yearsChanged?: string;
  growingNow?: string;
  nicknames?: string;
  pet?: string;
  proposal?: string;
  memorable?: string;
  songMoment?: string;
  complement?: string;
  wish?: string;
  mood?: 'funny' | 'emotional' | 'mix' | 'party';
  addressAs?: 'male' | 'female' | 'plural';
  peopleToMention?: string;
  story: string;
  instructions: string;
  song: string;
  genres: string[];
  voice?: VocalistId;
  photoOrder?: string[];
  format: VideoFormatId;
  subtitles: SubtitlesId;
  captionColor?: string;
  highlightColor?: string;
  karaoke?: 'off' | 'word' | 'surround';
  rights: boolean;
}
export interface Project {
  id: string;
  reference: string;
  product: Product;
  duration: 'short' | 'medium' | 'long' | null;
  experience: string;
  occasion: string;
  description: string;
  date: string | null;
  estimate: number;
  confirmed: number | null;
  payment: string;
  status: string;
  count: number;
  limits: Limits | null;
  token?: string;
  expires: string | null;
  version: number;
  updated_at: string;
  data: Partial<Details>;
  missing: string[];
  photo_started_at?: string | null;
  photo_completed_at?: string | null;
  photo_legacy?: boolean;
  materials_submitted_at?: string | null;
}
@Component({
  imports: [EventDate, FormsModule, VideoFramePreviewComponent, Photos],
  templateUrl: './area.html',
  styleUrls: ['./journey.scss', './area.scss', './dialog.scss'],
})
export class Area extends View {
  collection = location.pathname === '/collect';
  token = collectionToken;
  recipients: string[] = [];
  get collectionTitle() {
    const title = this.t('אוספים תמונות יחד', 'Collect photos together');
    const joined = this.joinNames(this.recipients);
    return joined ? title + this.t(' עבור ', ' for ') + joined : title;
  }
  get projectRecipients() {
    const name = (value?: string) => (value ?? '').replace(/\s+/g, ' ').trim();
    const people = name(this.d.people);
    if (this.couple) {
      const partners = [name(this.d.partner1Name), name(this.d.partner2Name)].filter(Boolean);
      if (partners.length) return partners;
      return people
        .split(/\s*(?:&|\/|,)\s*|\s+ו\s+/)
        .map(name)
        .filter(Boolean);
    }
    const person = name(this.d.personName) || name(people.split(' · ')[0]);
    return person ? [person] : [];
  }
  siteHome = location.pathname.startsWith('/weddings') ? '/weddings' : '/clips';
  home = this.siteHome;
  player = inject(StylePreviewPlayer);
  tones = STYLE_TONES;
  voices = VOICE_TONES;
  voiceIds = ['male', 'female', 'both', 'surprise'] as const;
  formats = VIDEO_FORMAT_OPTIONS;
  captions = FORMAT_CAPTIONS;
  subtitleIds = ['full', 'none'] as const;
  modes = ['off', 'word', 'surround'] as const;
  defaultColor = DEFAULT_SUBTITLES_COLOR;
  defaultHighlight = DEFAULT_SUBTITLES_HIGHLIGHT_COLOR;
  instruments = ['🪩', '🎸', '🪕', '🎹', '🎧', '🎤', '🪕', '🎷', '🥁', '♪', '✦'];
  styles = SONG_STYLE_OPTIONS;
  style = localizedSongStyleLabel;
  email = '';
  code = '';
  sent = false;
  demoCode = '';
  busy = false;
  error = '';
  get loginMissing() {
    const fields: string[] = [];
    if (!this.email.trim()) fields.push(this.t('מייל', 'Email'));
    if (!/^[0-9]{4}$/.test(this.code.trim())) fields.push(this.t('קוד מהמייל', 'Email code'));
    return fields.join(', ');
  }
  get loginBlocked() {
    return !!this.loginMissing || (!!this.email.trim() && !validEmail(this.email));
  }
  get loginTip() {
    if (this.email.trim() && !validEmail(this.email)) return this.i.t('validation.emailInvalid');
    if (this.loginMissing)
      return this.i.tf('validation.completeFields', { fields: this.loginMissing });
    return this.unknownEmail ? '' : this.error;
  }
  unknownEmail = false;
  get unknownEmailMessage() {
    return this.t(
      'לא מצאנו פנייה עם כתובת המייל הזו. בדקו שהזנתם את המייל שבו השתמשתם בפנייה.',
      'We couldn’t find an inquiry with this email address. Check that you entered the email you used for your inquiry.',
    );
  }
  projects?: Project[];
  current?: Project;
  d!: Details;
  dirty = false;
  saving = false;
  conflict = false;
  failed = false;
  uploading = false;
  timer?: ReturnType<typeof setTimeout>;
  constructor() {
    super();
    if (this.home === '/weddings') document.documentElement.classList.add('weddings-theme');
    if (!this.collection) void this.load();
  }
  sessionDialog = viewChild<ElementRef<HTMLDialogElement>>('sessionDialog');
  expired = false;
  reauthError = '';
  expire() {
    if (!this.projects || this.expired) return;
    this.expired = true;
    this.code = '';
    this.sent = false;
    this.reauthError = '';
    this.demoCode = '';
    const dialog = this.sessionDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    this.cd.markForCheck();
  }
  async reconnect(verify: boolean) {
    if (
      this.busy ||
      !this.expired ||
      !validEmail(this.email.trim()) ||
      (verify && this.loginBlocked)
    )
      return;
    this.busy = true;
    this.reauthError = '';
    try {
      const result = await api<{ demoCode?: string; unknown?: boolean }>('login', {
        email: this.email.trim(),
        ...(verify ? { code: this.code.trim() } : {}),
      });
      if (result.unknown) {
        this.sent = false;
        this.code = '';
        this.reauthError = this.unknownEmailMessage;
        return;
      }
      this.code = '';
      if (!verify) {
        this.sent = true;
        this.demoCode = result.demoCode ?? '';
        return;
      }
      this.sent = false;
      this.demoCode = '';
      const projects = await api<Project[]>('projects', { language: this.i.locale() });
      if (this.current && !projects.some((p) => p.id === this.current!.id)) {
        this.reauthError = this.t('התחברו עם המייל של הפרויקט', 'Use the email for this project');
        return;
      }
      const active = this.current;
      this.projects = projects.map((p) => (active && p.id === active.id ? active : p));
      this.expired = false;
      this.error = '';
      this.sessionDialog()?.nativeElement.close();
      if (this.dirty) await this.save();
      this.photos()?.refreshList();
    } catch (e) {
      this.reauthError =
        e === 429
          ? this.t('חכו כמה דקות ונסו שוב', 'Please wait and retry')
          : this.t('הכניסה לא הושלמה. נסו שוב', 'Sign-in failed. Please retry');
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }
  async run(fn: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.unknownEmail = false;
    try {
      await fn();
    } catch (e) {
      if (e === 401 && this.projects) {
        this.expire();
        return;
      }
      this.error =
        e === 429
          ? this.t('המתינו כמה דקות לפני ניסיון נוסף', 'Please wait a few minutes before retrying')
          : e === 401
            ? this.t(
                'הקוד שגוי או פג תוקף. בקשו קוד חדש.',
                'Invalid or expired code. Request a new one.',
              )
            : e === 400
              ? this.i.t('validation.emailInvalid')
              : this.t('הפעולה לא הושלמה. נסו שוב.', 'Couldn’t finish. Please retry.');
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }
  async load() {
    await this.run(async () => {
      try {
        this.projects = await api<Project[]>('projects', { language: this.i.locale() });
        this.analytics.track('area_accessed', {
          experience: this.home === '/weddings' ? 'weddings' : 'clips',
        });
      } catch (e) {
        if (e !== 401) throw e;
      }
    });
  }
  loginTried = false;
  async login(verify: boolean) {
    if (verify ? this.loginBlocked : !validEmail(this.email.trim())) {
      this.loginTried = true;
      this.cd.markForCheck();
      return;
    }
    this.loginTried = false;
    await this.run(async () => {
      const response = await api<{ demoCode?: string; unknown?: boolean }>('login', {
        email: this.email.trim(),
        ...(verify ? { code: this.code.trim() } : {}),
      });
      if (response.unknown) {
        this.unknownEmail = true;
        this.error = this.unknownEmailMessage;
        this.sent = false;
        this.code = '';
        this.demoCode = '';
        return;
      }
      this.demoCode = response.demoCode ?? '';
      this.sent = true;
      this.code = '';
      if (verify) {
        this.projects = await api<Project[]>('projects', { language: this.i.locale() });
        this.analytics.track('area_accessed', {
          experience: this.home === '/weddings' ? 'weddings' : 'clips',
        });
        this.code = '';
        this.sent = false;
      }
    });
  }
  async logout() {
    await this.run(async () => {
      await api('logout', {});
      this.projects = undefined;
      this.email = '';
      void import('../../shared/utils/photo-queue.util').then((queue) => queue.clearQueuedPhotos()).catch(() => undefined);
      this.close();
    });
  }
  occasionLabel(value: string) {
    const option = OCCASION_OPTIONS.find(
      ({ id, label }) =>
        id !== 'other' && (value === id || value === label.he || value === label.en),
    );
    return option ? this.i.tx(option.label) : value;
  }
  deleting?: Project;
  async removeProject(dialog: HTMLDialogElement) {
    const p = this.deleting;
    if (!p || !dialog.open || this.busy) return;
    dialog.close();
    await this.run(async () => {
      await api('delete', { id: p.id });
      this.projects = this.projects?.filter((item) => item.id !== p.id);
    });
  }
  open(p: Project) {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    this.showExperience(p.experience);
    this.current = p;
    this.d = {
      ...(p.product === 'video_existing_song' ? {} : { songLanguage: this.i.locale() }),
      relation: '',
      customStyle: '',
      karaoke: 'off',
      date: p.date ?? null,
      people: '',
      personName: '',
      partner1Name: '',
      partner2Name: '',
      pronunciation: '',
      age: '',
      yearsTogether: '',
      about1: '',
      about2: '',
      passions: '',
      occasionWhy: '',
      howMet: '',
      lifeTogether: '',
      loveAbout: '',
      familyCircle: '',
      dreams: '',
      dailyLife: '',
      catchphrase: '',
      thisYear: '',
      yearsChanged: '',
      growingNow: '',
      nicknames: '',
      pet: '',
      proposal: '',
      memorable: '',
      songMoment: '',
      complement: '',
      wish: '',
      peopleToMention: '',
      story: '',
      instructions: p.description ?? '',
      song: '',
      genres: [],

      format: 'landscape',
      subtitles: 'full',
      rights: false,
      ...p.data,
    };
    // Older drafts may have a free-form language. Ask for a new choice.
    if (this.d.songLanguage && !songLanguages.includes(this.d.songLanguage)) {
      this.d.songLanguage = undefined;
    }
    Reflect.deleteProperty(this.d, 'otherLanguage');
    if (this.d.subtitles === 'selected') this.d.subtitles = 'full';
    if (this.d.subtitles === 'none') this.d.karaoke = 'off';

    const mentions = [this.d.peopleToMention, this.d.pet].filter(Boolean).join(' · ');
    if (mentions.length <= 500) {
      this.d.peopleToMention = mentions;
      this.d.pet = '';
    }
    const phrases = [this.d.nicknames, this.d.catchphrase].filter(Boolean).join(' · ');
    if (this.writingSong && phrases.length <= 500) {
      this.d.catchphrase = phrases;
      this.d.nicknames = '';
    }
    this.restoreNames();
    this.error = '';
    this.failed = this.conflict = this.dirty = false;
    // A previously complete draft can be submitted without another edit.
    if (
      p.status === 'inquiry' &&
      p.version > 0 &&
      this.writingSong &&
      !p.data?.songLanguage &&
      this.storySectionDone
    )
      this.change();
  }
  close() {
    this.player.stop();
    this.current = undefined;
    this.uploading = false;
    this.showExperience(this.siteHome === '/weddings' ? 'weddings' : 'clips');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    this.error = '';
  }
  private showExperience(experience: string) {
    this.home = experience === 'weddings' ? '/weddings' : '/clips';
    document.documentElement.classList.toggle('weddings-theme', this.home === '/weddings');
    document.title =
      this.home === '/weddings'
        ? 'YERUSHALMI.AI | קליפי חתונה ושירים אישיים'
        : 'YERUSHALMI.AI | קליפים מוזיקליים ושירים בהתאמה אישית';
    if (this.collection) return;
    const path = this.home + '/projects';
    if (location.pathname !== path) history.replaceState(history.state, '', path);
  }
  get locked() {
    return this.saving || this.dirty || this.uploading || this.busy;
  }
  leaveOpen = false;
  requestClose() {
    if (this.photos()?.uploadingNow || this.photos()?.unsent) {
      this.leaveOpen = true;
      this.cd.markForCheck();
      return;
    }
    this.close();
  }
  @HostListener('window:beforeunload', ['$event']) prevent(e: BeforeUnloadEvent) {
    if (this.locked) e.preventDefault();
  }
  ngOnDestroy() {
    document.documentElement.classList.remove('weddings-theme');
    clearTimeout(this.timer);
    this.player.stop();
  }
  change() {
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(), 600);
  }
  async save() {
    const p = this.current;
    if (!p || this.expired || !this.dirty || this.saving || this.conflict) return;
    this.saving = true;
    this.failed = false;
    this.dirty = false;
    this.cd.markForCheck();
    const data = { ...this.pack(), date: this.d.date || null };
    try {
      const saved = await api<{ version: number; updated_at: string }>('save', {
        id: p.id,
        data,
        version: p.version,
      });
      Object.assign(p, saved, { data });
    } catch (e) {
      this.failed = true;
      this.dirty = true;
      this.conflict = e === 409;
      if (e === 401) this.expire();
    } finally {
      this.saving = false;
      this.cd.markForCheck();
      if (this.dirty && !this.failed) this.change();
    }
  }
  get creators() {
    return creators.filter(
      (id) =>
        id === this.d.creator ||
        (id === 'partner'
          ? !this.couple && !this.mitzvah
          : id === 'children'
            ? !this.mitzvah
            : true),
    );
  }
  creatorLabel(id: (typeof creators)[number]) {
    switch (id) {
      case 'parents':
        return this.t('הורים', 'Parents');
      case 'children':
        return this.t('ילדים', 'Children');
      case 'partner':
        return this.t('בן או בת זוג', 'Partner');
      case 'family':
        return this.t('משפחה', 'Family');
      case 'friends':
        return this.t('חברים', 'Friends');
      case 'other':
        return this.t('אחר', 'Other');
      case 'self':
        return this.couple
          ? this.t('אנחנו בני הזוג', 'We’re the couple')
          : this.t('לעצמי', 'For myself');
    }
  }
  get eventId() {
    return eventKind(this.current?.occasion);
  }
  get couple() {
    return ['wedding', 'anniversary'].includes(this.eventId);
  }
  get mitzvah() {
    return ['bar_mitzvah', 'bat_mitzvah'].includes(this.eventId);
  }
  get self() {
    return this.d.creator === 'self';
  }
  get writingSong() {
    return this.current?.product !== 'video_existing_song';
  }
  get rules() {
    return questionnaireRules(this.eventId, this.current!.product, this.d.creator);
  }
  get namesReady() {
    return this.couple
      ? !!(this.d.partner1Name?.trim() && this.d.partner2Name?.trim())
      : !!this.d.personName?.trim();
  }
  readonly languages = songLanguages;
  languageLabel(id: (typeof songLanguages)[number]) {
    return id === 'he' ? this.t('עברית', 'Hebrew') : this.t('אנגלית', 'English');
  }
  get optionalHint() {
    return this.writingSong
      ? this.t(
          'מספיקות כמה שורות לכל תשובה. לא כל השדות הם חובה, ואפשר לחזור להשלמת הטופס בהמשך.',
          'A few lines per answer are enough. You can skip optional questions and come back later.',
        )
      : this.t(
          'כבר בחרתם שיר? מספיק לציין למי הקליפ מיועד ולהוסיף את השיר והתמונות.',
          'Tell us who the video is for, add your song and upload your photos.',
        );
  }
  get gender() {
    return this.eventId === 'bar_mitzvah'
      ? 'male'
      : this.eventId === 'bat_mitzvah'
        ? 'female'
        : this.d.addressAs;
  }
  private byGender(m: string, f: string, p: string, neutral: string) {
    return this.gender === 'male'
      ? m
      : this.gender === 'female'
        ? f
        : this.gender === 'plural'
          ? p
          : neutral;
  }
  get relationLabel() {
    return this.couple
      ? this.t('מה הקשר שלכם לבני הזוג?', 'How do you know the couple?')
      : this.t(
          this.byGender(
            'מה הקשר שלכם אליו?',
            'מה הקשר שלכם אליה?',
            'מה הקשר שלכם אליהם?',
            'מה הקשר ביניכם?',
          ),
          'What is your relationship?',
        );
  }
  get ageLabel() {
    return this.t(
      this.self
        ? 'איזה גיל חוגגים השנה?'
        : this.byGender(
            'איזה גיל הוא חוגג?',
            'איזה גיל היא חוגגת?',
            'אילו גילים הם חוגגים?',
            'איזה גיל חוגגים?',
          ),
      this.self ? 'How old are you turning?' : 'How old are they turning?',
    );
  }
  get addressPrompt() {
    return this.self
      ? this.t('באיזו לשון לפנות בשיר?', 'How should we address you?')
      : this.t('באיזו לשון לפנות בשיר?', 'Which pronouns should we use?');
  }
  get moodPrompt() {
    return this.t(
      (this.self || this.d.creator === 'partner') && !this.couple && this.gender !== 'plural'
        ? 'איזה אופי מתאים לשיר שלך?'
        : 'איזה אופי תרצו לשיר?',
      'What mood should the song have?',
    );
  }
  get styleHint() {
    return this.t('אפשר לבחור כמה סגנונות או לתת לנו להפתיע', 'Mix genres or let us surprise you');
  }
  get storyRows(): [boolean, string][] {
    const d = this.d,
      r = this.rules;
    const rows: [boolean, string][] = [
      [!!d.creator, this.t('מי מכין את המתנה', 'Creator')],
      [this.namesReady, this.t('שמות', 'Names')],
    ];
    if (r.relation) rows.push([!!d.relation?.trim(), this.t('הקשר שלכם', 'Relationship')]);
    if (r.age) rows.push([!!d.age?.trim(), this.t('גיל', 'Age')]);
    if (r.address) rows.push([!!d.addressAs, this.t('פנייה בשיר', 'Pronouns')]);
    if (r.years)
      rows.push([!!d.yearsTogether?.trim(), this.t('שנות נישואים', 'Years of marriage')]);
    for (const key of r.fields) rows.push([!!d[key]?.trim(), this.question(key).short]);
    if (this.writingSong) rows.push([!!d.mood, this.t('אופי השיר', 'Mood')]);
    return rows;
  }
  get storySectionDone() {
    return this.storyRows.every(([ok]) => ok);
  }
  get briefAnswers() {
    const answers = this.rules.fields.map((key) => this.d[key]?.trim() || '');
    return (
      answers.length > 0 &&
      answers.every(Boolean) &&
      answers.join('').replace(/\s/g, '').length < 100
    );
  }
  question(key: StoryKey) {
    const self = this.self,
      wedding = this.eventId === 'wedding',
      creator = this.d.creator;
    const q = (short: string, label: string, hint: string, max = 2000) => ({
      short,
      label,
      hint,
      max,
    });
    const t = (he: string, en: string) => this.t(he, en);
    const g = (m: string, f: string, p: string, n: string) => this.byGender(m, f, p, n);
    const memory =
      creator === 'friends'
        ? t(
            'למשל, בטיול השנתי פספסנו את האוטובוס ומאז זו הבדיחה של החבורה.',
            'Think of the time you missed the bus and it became a running joke among friends.',
          )
        : creator === 'parents'
          ? t(
              'אפשר לחזור לרגע קטן מהילדות שעדיין מעלה חיוך בבית.',
              'Think of a childhood moment that still makes you smile.',
            )
          : creator === 'children'
            ? t(
                'למשל, בכל שבת בילדות שלנו היינו קמים לריח של פנקייקים.',
                'For example, we woke up to the smell of pancakes every Saturday growing up.',
              )
            : creator === 'partner'
              ? t(
                  'אולי הדייט הראשון או מחווה קטנה שנשארה בלב.',
                  'Try your first date or a small gesture you still remember.',
                )
              : creator === 'family'
                ? t(
                    'למשל, מי התחיל מסורת משפחתית שעד היום אף אחד לא מוכן לוותר עליה?',
                    'Who started a family tradition that nobody wants to give up?',
                  )
                : t(
                    'איפה זה קרה, מי היה שם ומה נאמר באותו רגע?',
                    'Where were you, who was there and what was said?',
                  );
    switch (key) {
      case 'about1':
      case 'about2': {
        const name = this.partnerName(key === 'about1' ? 1 : 2);
        const label = this.couple
          ? t('מה מיוחד אצל ' + name + '?', 'What makes ' + name + ' unique?')
          : self
            ? t(
                g(
                  'איך אתה מתאר את עצמך ומה מייחד אותך?',
                  'איך את מתארת את עצמך ומה מייחד אותך?',
                  'מה מייחד אתכם?',
                  'מה הכי מאפיין אותך?',
                ),
                'What makes you unique?',
              )
            : t(
                g(
                  'מה מייחד אותו?',
                  'מה מייחד אותה?',
                  'מה מייחד אותם?',
                  'מה מיוחד במי שהשיר מוקדש לו?',
                ),
                'What makes them unique?',
              );
        return q(
          this.couple ? t('על ' + name, 'About ' + name) : t('אופי', 'Personality'),
          label,
          this.mitzvah
            ? t(
                'אפשר לספר על תכונה בולטת או על הרגל שכולם בבית מכירים.',
                'A distinctive trait or habit everyone at home knows.',
              )
            : t(
                'למשל, תמיד מגיעים עם עוגה גם כשמבקשים לא להביא כלום. אפשר לספר על אופי, תחביבים והרגלים.',
                'For example, always showing up with a cake even when asked to bring nothing. Think of traits, interests or quirks.',
              ),
          1200,
        );
      }
      case 'howMet':
        return q(
          t('תחילת הקשר', 'How it began'),
          self
            ? t('איך הכרתם ואיך התחיל הקשר?', 'How did you meet and get together?')
            : t('איך הם הכירו ואיך התחיל הקשר?', 'How did they meet and get together?'),
          self
            ? t('איפה נפגשתם ומה זכור לכם מההתחלה?', 'Where did you meet and what do you remember?')
            : t(
                'לא מכירים את סיפור ההיכרות? אפשר לספר על הפעם הראשונה שפגשתם אותם כזוג.',
                'If you don’t know how they met, describe the first time you saw them together.',
              ),
        );
      case 'lifeTogether':
        return q(
          t('הזוגיות', 'Life together'),
          self
            ? t('מה מייחד את הזוגיות שלכם היום?', 'What makes your relationship unique today?')
            : t('מה מייחד את הזוגיות שלהם היום?', 'What makes their relationship unique today?'),
          t(
            'מי מתכנן כל טיול ומי אורז ברגע האחרון? איך נראית שבת טיפוסית יחד?',
            'Who plans every trip and who packs at the last minute? What does a typical Saturday look like?',
          ),
        );
      case 'passions':
        return q(
          t('תחביבים', 'Interests'),
          self
            ? t(
                g(
                  'מה אתה הכי אוהב לעשות?',
                  'מה את הכי אוהבת לעשות?',
                  'מה אתם הכי אוהבים לעשות?',
                  'מה התחביבים שלך?',
                ),
                'What do you love doing?',
              )
            : t(
                g(
                  'מה הוא הכי אוהב לעשות?',
                  'מה היא הכי אוהבת לעשות?',
                  'מה הם הכי אוהבים לעשות?',
                  'מה התחביבים האהובים?',
                ),
                'What do they love doing?',
              ),
          t(
            'למשל, כדורגל עם החברים בכל שישי או אפיית עוגיות עם סבתא.',
            'For example, Friday football with friends or baking cookies with Grandma.',
          ),
        );
      case 'occasionWhy':
        return q(
          t('משמעות האירוע', 'Occasion'),
          self
            ? t(
                this.gender === 'plural'
                  ? 'מה מציינים ולמה זה חשוב לכם?'
                  : 'מה מציינים ולמה זה חשוב לך?',
                'What are you marking and why does it matter to you?',
              )
            : t(
                'מה מציינים ומה המשמעות של האירוע עבורכם?',
                'What is the occasion and why does it matter to you?',
              ),
          t(
            'למשל, פרישה אחרי שלושים שנה של הוראה באותו בית ספר.',
            'For example, retirement after thirty years teaching at the same school.',
          ),
        );
      case 'story': {
        let label = self
          ? t(
              this.gender === 'plural'
                ? 'איזה רגע מהחיים שלכם כדאי להפוך לבית בשיר?'
                : 'איזה רגע מהחיים שלך כדאי להפוך לבית בשיר?',
              'What moment from your life should become a verse?',
            )
          : t(
              g(
                'איזה סיפור הכי מאפיין אותו?',
                'איזה סיפור הכי מאפיין אותה?',
                'איזה סיפור הכי מאפיין אותם?',
                'איזה רגע חשוב להכניס לשיר?',
              ),
              'Which story captures their personality?',
            );
        let hint = memory;
        if (wedding)
          label = self
            ? t(
                'איזה רגע שמאפיין אתכם כזוג תרצו לשלב בשיר?',
                'What moment captures who you are as a couple?',
              )
            : t(
                'איזה סיפור ממחיש הכי טוב מי הם כזוג?',
                'Which story best captures them as a couple?',
              );
        if (this.eventId === 'anniversary') {
          label = self
            ? t('איזו דרך עברתם יחד?', 'What milestones have you shared?')
            : t('איזו דרך הם עברו יחד?', 'What milestones have they shared?');
          hint = t(
            'למשל, הדירה הראשונה, הקמת משפחה, מעבר לעיר חדשה או התמודדות משותפת עם אתגר.',
            'Think of a first home, starting a family, moving cities or facing a challenge together.',
          );
        }
        if (this.mitzvah)
          label = self
            ? t(
                'איזה רגע מהילדות זכור לך במיוחד, או מתי הרגשת שהתבגרת?',
                'What childhood memory or moment of growing up stands out to you?',
              )
            : t(
                this.gender === 'male'
                  ? 'איזה סיפור מהילדות שלו זכור לכם, או מתי ראיתם כמה הוא גדל?'
                  : 'איזה סיפור מהילדות שלה זכור לכם, או מתי ראיתם כמה היא גדלה?',
                'What childhood story or moment of growing up stands out?',
              );
        if (this.eventId === 'just_because' && !self)
          label = t(
            'איזה רגע משותף ממחיש את הקשר ביניכם?',
            'What shared memory captures your bond?',
          );
        if (creator === 'partner' && this.eventId === 'birthday')
          label = t(
            'איזה זיכרון משותף הכי משקף את האהבה שלכם?',
            'Which moment from your relationship should we celebrate in the song?',
          );
        if (this.eventId === 'other')
          label = t(
            'איזה רגע מהדרך לאירוע חשוב לשלב בשיר?',
            'Which moment leading up to the occasion belongs in the song?',
          );
        return q(t('סיפור', 'Story'), label, hint, 8000);
      }
      case 'wish':
        return q(
          t('מסר אישי', 'Message'),
          creator === 'partner'
            ? t(
                g(
                  'מה חשוב לך לומר לו בשיר?',
                  'מה חשוב לך לומר לה בשיר?',
                  'מה חשוב לך לומר להם בשיר?',
                  'מה המסר שלך לשיר?',
                ),
                'What would you like to tell your partner?',
              )
            : self
              ? t(
                  g(
                    'מה תרצה לומר לעצמך בשיר?',
                    'מה תרצי לומר לעצמך בשיר?',
                    'מה תרצו לומר לעצמכם בשיר?',
                    'מה חשוב לך לומר לעצמך בשיר?',
                  ),
                  'What would you like to say to yourself in the song?',
                )
              : t(
                  g(
                    'מה תרצו להגיד או לאחל לו בשיר?',
                    'מה תרצו להגיד או לאחל לה בשיר?',
                    'מה תרצו להגיד או לאחל להם בשיר?',
                    'איזה מסר תרצו להעביר בשיר?',
                  ),
                  'What would you like to say or wish them in the song?',
                ),
          this.mitzvah
            ? t('מה הכי חשוב לקחת לפרק הבא בחיים?', 'What matters most for this next chapter?')
            : t(
                'למשל, שתמיד יהיה לך האומץ להתחיל מחדש.',
                'For example, may you always have the courage to start over.',
              ),
        );
    }
  }
  moods = ['funny', 'emotional', 'mix', 'party'] as const;
  addresses = ['male', 'female', 'plural'] as const;
  moodLabel(id: (typeof this.moods)[number]) {
    if (id === 'funny') return this.t('מצחיק וקצבי', 'Funny and upbeat');
    if (id === 'emotional') return this.t('מרגש', 'Emotional');
    if (id === 'party') return this.t('מסיבה והרמות', 'Party energy');
    return this.t('שילוב של צחוק ורגש', 'A mix of laughs and emotion');
  }
  addressLabel(id: (typeof this.addresses)[number]) {
    if (id === 'male') return this.t(this.self ? 'זכר' : 'הוא', this.self ? 'Masculine' : 'He');
    if (id === 'female') return this.t(this.self ? 'נקבה' : 'היא', this.self ? 'Feminine' : 'She');
    return this.t(this.self ? 'רבים' : 'הם', this.self ? 'Plural' : 'They');
  }
  partnerName(which: 1 | 2) {
    const named = (which === 1 ? this.d.partner1Name : this.d.partner2Name)?.trim();
    if (named) return named;
    return which === 1
      ? this.t('בן/בת הזוג הראשון/ה', 'the first partner')
      : this.t('בן/בת הזוג השני/ה', 'the second partner');
  }
  private restoreNames() {
    const people = this.d.people?.trim();
    if (!people) return;
    if (this.couple) {
      if (this.d.partner1Name?.trim() || this.d.partner2Name?.trim()) return;
      const parts = people
        .split(/\s*(?:&|\/|,)\s*|\s+ו\s+/)
        .map((part) => part.trim())
        .filter(Boolean);
      this.d.partner1Name = parts[0] || people;
      this.d.partner2Name = parts[1] || '';
      return;
    }
    if (!this.d.personName?.trim()) this.d.personName = people.split(' · ')[0];
  }
  private pack() {
    const people = this.couple
      ? [this.d.partner1Name, this.d.partner2Name]
          .map((value) => value?.trim())
          .filter(Boolean)
          .join(' & ')
      : this.d.personName?.trim() || '';
    return {
      ...this.d,
      people: people.slice(0, 500),
      customStyle: this.d.genres.includes('אחר') ? this.d.customStyle : '',
      relation: this.rules.relation ? this.d.relation : '',
    };
  }
  get nameLabel() {
    if (!this.writingSong)
      return this.self
        ? this.t('באיזה שם להציג אותך בקליפ?', 'Which name should appear in the video?')
        : this.t(
            'מי במרכז הקליפ? כתבו את השם שיופיע',
            'Who is the video about? Enter the name to show',
          );
    return this.self
      ? this.t('אילו שמות או כינויים לשלב בשיר?', 'Which names should we use in the song?')
      : this.t(
          'למי השיר מוקדש? כתבו את השם שנשלב בשיר',
          'Who is the song for? Enter the name to use in the lyrics',
        );
  }
  get yearsTogetherLabel() {
    if (this.eventId === 'anniversary')
      return this.self
        ? this.t('כמה שנות נישואים אתם חוגגים?', 'How many years of marriage are you celebrating?')
        : this.t('כמה שנות נישואים הם חוגגים?', 'How many years of marriage are they celebrating?');
    return this.self
      ? this.t('כמה זמן אתם יחד? (רשות)', 'How long have you been together? (optional)')
      : this.t('כמה זמן הם יחד? (רשות)', 'How long have they been together? (optional)');
  }
  toggle(style: string) {
    const genres = this.d.genres;
    if (genres.includes(style)) {
      if (this.player.playingId() === 'style:' + style) this.player.stop();
    } else this.player.playStyle(style);
    this.d.genres = genres.includes(style) ? genres.filter((g) => g !== style) : [...genres, style];
    this.change();
  }
  chooseVoice(voice: VocalistId) {
    if (this.d.voice === voice && this.player.playingId() === 'voice:' + voice) this.player.stop();
    else this.player.playVoice(voice);
    if (this.d.voice === voice) return;
    this.d.voice = voice;
    this.change();
  }
  get required() {
    const p = this.current!,
      d = this.d,
      q = p.limits;
    const rows: [boolean, string][] = [
      ...this.storyRows,
      [d.rights, this.t('אישור זכויות', 'Permission')],
    ];
    if (this.writingSong) rows.push([!!d.songLanguage, this.t('שפת השיר', 'Song language')]);
    if (this.datePicker()?.error()) rows.push([false, this.t('תאריך תקין', 'Valid date')]);
    if (q && p.count < q.min)
      rows.push([
        false,
        this.t('תמונות נוספות להעלאה · ', 'More photos to upload · ') + (q.min - p.count),
      ]);
    if (p.product !== 'video_existing_song' && d.genres.length === 1 && d.genres.includes('אחר'))
      rows.push([!!d.customStyle?.trim(), this.t('סגנון אחר', 'Other genre')]);
    if (p.product === 'video_existing_song')
      rows.push([!!d.song.trim(), this.t('שם השיר או קישור', 'Song title or link')]);
    if (p.product !== 'video_existing_song')
      rows.push(
        [!!d.genres.length, this.t('סגנון מוזיקלי', 'Genre')],
        [!!d.voice, this.t('קול', 'Vocals')],
      );
    return rows;
  }
  get savedTime() {
    return new Date(this.current!.updated_at).toLocaleString(this.i.isEnglish() ? 'en' : 'he');
  }
  reload() {
    this.dirty = false;
    location.reload();
  }
  get missing() {
    return this.required
      .filter((row) => !row[0])
      .map((row) => row[1])
      .join(' · ');
  }

  photos = viewChild(Photos);
  datePicker = viewChild(EventDate);
  get finishBlocker() {
    if (this.busy) return this.t('שולחים את הטופס…', 'Submitting…');
    if (this.conflict)
      return this.t('טענו את גרסת השרת לפני השליחה', 'Reload the latest version before submitting');
    if (this.failed)
      return this.t('השמירה נכשלה. נסו לשמור שוב', 'Save failed. Please retry saving');
    if (this.saving || this.dirty) return this.t('שומרים את הפרטים…', 'Saving details…');
    if (this.photos()?.uploadingNow)
      return this.t('ממתינים לסיום העלאת התמונות…', 'Waiting for photo uploads to finish…');
    if (this.photos()?.failedUploads)
      return this.t('יש תמונות שהעלאתן נכשלה. נסו שוב לפני השליחה.', 'Some photo uploads failed. Retry before submitting.');
    if (this.photos()?.pendingRemovals.length)
      return this.t('ממתינים לסיום עדכון התמונות…', 'Waiting for photo updates…');
    return '';
  }
  get photoWarning() {
    const local = this.photos()?.unsent || 0;
    const removing = this.photos()?.pendingRemovals.length || 0;
    return [
      local
        ? this.t('תמונות שעדיין לא נשמרו · ', 'Photos that are not saved yet · ') + local
        : '',
      removing
        ? this.t(
            'תמונות שסומנו להסרה ולא נשמרו · ',
            'Photos marked for removal that were not saved · ',
          ) + removing
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  get lockNotice() {
    if (!this.current?.limits)
      return this.t('לאחר השליחה הפרויקט יינעל לשינויים.', 'Submitting locks the project.');
    return this.t(
      'לאחר השליחה הפרויקט יינעל לשינויים וקישור העלאת התמונות ייסגר.',
      'Submitting locks the project and closes the upload link.',
    );
  }
  get submitBlocked() {
    return !!(this.missing || this.finishBlocker || this.expired);
  }
  reviewSubmission(dialog: HTMLDialogElement) {
    if (!this.submitBlocked) dialog.showModal();
  }
  async finish(dialog: HTMLDialogElement) {
    if (!dialog.open || this.submitBlocked) return;
    dialog.close();
    const p = this.current!;
    await this.run(async () => {
      try {
        await api('finish', { id: p.id, version: p.version });
      } catch (failure) {
        if (failure !== 409) throw failure;
        const rows = await api<Project[]>('projects', { language: this.i.locale() });
        const fresh = rows.find((row) => row.id === p.id);
        if (fresh?.status !== 'ready') throw failure;
      }
      void import('../../shared/utils/photo-queue.util').then((queue) => queue.clearQueuedPhotos(p.id)).catch(() => undefined);
      p.status = 'ready';
      this.close();
      this.reportMaterialsSubmitted(p);
    });
  }
  private reportMaterialsSubmitted(p: Project) {
    const key = 'yerushalmi.materials-report.v1';
    let reported: Record<string, string> = {};
    try {
      reported = JSON.parse(localStorage.getItem(key) || '{}');
    } catch {}
    if (reported[p.id]) return;
    const eventId = crypto.randomUUID();
    reported[p.id] = eventId;
    try {
      localStorage.setItem(key, JSON.stringify(reported));
    } catch {}
    this.analytics.track(
      'materials_submitted',
      {
        experience: p.experience,
        product_id: p.product,
      },
      { eventId },
    );
  }
  status(p: Project) {
    return (
      {
        inquiry: this.t('איסוף פרטים', 'Collecting details'),
        ready: this.t('ממתין לאישור העסק', 'Awaiting business approval'),
        production: this.t('בהפקה', 'In production'),
        delivered: this.t('נמסר', 'Delivered'),
      } as Record<string, string>
    )[p.status];
  }
}
