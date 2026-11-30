import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  PLATFORM_ID,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { WEDDINGS_MESSAGES } from '../../../weddings/weddings.messages';

@Component({
  selector: 'app-babylicious-summary-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './babylicious-summary-dialog.component.html',
  styleUrl: './babylicious-summary-dialog.component.scss',
})
export class BabyliciousSummaryDialogComponent implements OnDestroy {
  readonly i18n = inject(LocaleService);
  readonly msg = WEDDINGS_MESSAGES.demo.summaryDialog;
  readonly closed = output<void>();

  private readonly platformId = inject(PLATFORM_ID);
  private readonly dialogRef = viewChild<ElementRef<HTMLElement>>('dialog');
  private lockedScrollY = 0;
  private previouslyFocused: HTMLElement | null = null;

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;
    this.previouslyFocused = document.activeElement as HTMLElement | null;
    this.lockedScrollY = window.scrollY;
    document.body.classList.add('scroll-locked');
    document.body.style.top = `-${this.lockedScrollY}px`;
    queueMicrotask(() => this.dialogRef()?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    this.unlockScroll();
    this.restoreFocus();
  }

  close(): void {
    this.closed.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    event.preventDefault();
    this.close();
  }

  private unlockScroll(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const scrollY = this.lockedScrollY;
    document.body.classList.remove('scroll-locked');
    document.body.style.removeProperty('top');
    window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' });
  }

  private restoreFocus(): void {
    const el = this.previouslyFocused;
    if (!el?.focus) return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }
}
