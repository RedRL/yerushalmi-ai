import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Input,
  Output,
  EventEmitter,
  computed,
  inject,
  signal,
} from '@angular/core';
import { LocaleService } from '../../core/i18n/locale.service';
import { l10n, type L10nText } from '../../core/i18n/locale.types';
import {
  formatIsoDateToHeIl,
  isIsoDateBeforeToday,
  maskHeIlDateInput,
  parseHeIlDateToIso,
  todayIsoHeIl,
} from '../../shared/utils/he-date.util';
const WEEKDAY_LABELS: readonly L10nText[] = [
  l10n('א', 'S'),
  l10n('ב', 'M'),
  l10n('ג', 'T'),
  l10n('ד', 'W'),
  l10n('ה', 'T'),
  l10n('ו', 'F'),
  l10n('ש', 'S'),
];
const MONTH_LABELS: readonly L10nText[] = [
  l10n('ינואר', 'January'),
  l10n('פברואר', 'February'),
  l10n('מרץ', 'March'),
  l10n('אפריל', 'April'),
  l10n('מאי', 'May'),
  l10n('יוני', 'June'),
  l10n('יולי', 'July'),
  l10n('אוגוסט', 'August'),
  l10n('ספטמבר', 'September'),
  l10n('אוקטובר', 'October'),
  l10n('נובמבר', 'November'),
  l10n('דצמבר', 'December'),
];
@Component({ selector: 'app-event-date', templateUrl: './date.html', styleUrl: './date.scss' })
export class EventDate {
  readonly i18n = inject(LocaleService);
  readonly host = inject(ElementRef<HTMLElement>);
  readonly weekdayLabels = computed(() => WEEKDAY_LABELS.map((day) => this.i18n.tx(day)));
  readonly calendarMonth = signal(initialCalendarMonth(''));
  readonly calendarOpen = signal(false);
  readonly eventDateText = signal('');
  readonly mobile = signal(false);
  @Input() label = '';
  @Input() required = false;
  @Input() disabled = false;
  @Input() set value(iso: string | null) {
    this.eventDateText.set(formatIsoDateToHeIl(iso));
    this.calendarMonth.set(initialCalendarMonth(iso || ''));
  }
  @Output() valueChange = new EventEmitter<string>();
  constructor() {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width: 1023px)');
    const sync = () => {
      this.mobile.set(media.matches);
      this.calendarOpen.set(false);
    };
    sync();
    media.addEventListener('change', sync);
    inject(DestroyRef).onDestroy(() => media.removeEventListener('change', sync));
  }
  readonly error = computed(() => {
    const iso = parseHeIlDateToIso(this.eventDateText());
    return iso === null
      ? this.i18n.t('validation.eventDateInvalid')
      : iso && isIsoDateBeforeToday(iso)
        ? this.i18n.t('validation.eventDatePast')
        : '';
  });
  onEventDateInput(event: Event) {
    const input = event.target as HTMLInputElement;
    input.value = maskHeIlDateInput(input.value);
    this.eventDateText.set(input.value);
    if (!this.error()) this.valueChange.emit(this.nativeDateValue());
  }
  openNative(input: HTMLInputElement) {
    if (input.disabled) return;
    try {
      input.showPicker?.();
    } catch {
      // The browser opens its own picker on tap.
    }
  }
  onNativeDate(iso: string) {
    this.eventDateText.set(formatIsoDateToHeIl(iso));
    this.valueChange.emit(iso);
  }
  toggleCalendar() {
    this.calendarOpen.update((v) => !v);
  }
  readonly calendarTitle = computed(() => {
    const month = this.calendarMonth();
    return `${this.i18n.tx(MONTH_LABELS[month.getMonth()])} ${month.getFullYear()}`;
  });

  readonly selectedCalendarDay = computed(() => {
    const parsed = parseHeIlDateToIso(this.eventDateText());
    if (!parsed) return 0;
    const [year, month, day] = parsed.split('-').map(Number);
    const view = this.calendarMonth();
    if (year !== view.getFullYear() || month !== view.getMonth() + 1) return 0;
    return day ?? 0;
  });

  readonly todayCalendarDay = computed(() => {
    const [year, month, day] = todayIsoHeIl().split('-').map(Number);
    const view = this.calendarMonth();
    if (year !== view.getFullYear() || month !== view.getMonth() + 1) return 0;
    return day ?? 0;
  });

  readonly minEventDate = todayIsoHeIl;

  readonly nativeDateValue = computed(() => {
    const parsed = parseHeIlDateToIso(this.eventDateText());
    return parsed || '';
  });

  readonly canGoPrevMonth = computed(() => {
    const view = this.calendarMonth();
    const today = todayIsoHeIl();
    const [year, month] = today.split('-').map(Number);
    return view.getFullYear() > (year ?? 0) || view.getMonth() + 1 > (month ?? 0);
  });

  readonly calendarCells = computed(() => {
    const view = this.calendarMonth();
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const leading = first.getDay();
    return [
      ...Array.from({ length: leading }, () => 0),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
  });

  isPastCalendarDay(day: number): boolean {
    const view = this.calendarMonth();
    return isIsoDateBeforeToday(`${view.getFullYear()}-${pad2(view.getMonth() + 1)}-${pad2(day)}`);
  }

  shiftCalendarMonth(delta: number): void {
    if (delta < 0 && !this.canGoPrevMonth()) return;
    const current = this.calendarMonth();
    this.calendarMonth.set(new Date(current.getFullYear(), current.getMonth() + delta, 1));
  }

  revealToday(): void {
    const [year, month] = todayIsoHeIl().split('-').map(Number);
    this.calendarMonth.set(new Date(year ?? new Date().getFullYear(), (month ?? 1) - 1, 1));
  }

  selectCalendarDay(day: number): void {
    if (this.isPastCalendarDay(day)) return;
    const view = this.calendarMonth();
    const iso = `${view.getFullYear()}-${pad2(view.getMonth() + 1)}-${pad2(day)}`;
    this.valueChange.emit(iso);
    this.eventDateText.set(formatIsoDateToHeIl(iso));

    this.calendarOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.calendarOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.calendarOpen()) return;
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) {
      const element = target instanceof Element ? target : target.parentElement;
      if (element?.closest('.project-details-step__date-controls')) return;
    }
    this.calendarOpen.set(false);
  }
}
function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function initialCalendarMonth(iso: string): Date {
  const parsed = parseHeIlDateToIso(iso);
  if (parsed) {
    const [year, month] = parsed.split('-').map(Number);
    return new Date(year ?? new Date().getFullYear(), (month ?? 1) - 1, 1);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}
