import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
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
export class BabyliciousSummaryDialogComponent implements OnInit, OnDestroy {
  readonly i18n = inject(LocaleService);
  readonly msg = WEDDINGS_MESSAGES.demo.summaryDialog;
  readonly closed = output<void>();

  private readonly platformId = inject(PLATFORM_ID);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogRef = viewChild<ElementRef<HTMLElement>>('dialog');
  private previouslyFocused: HTMLElement | null = null;

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    // Leave the section stacking context. Later page sections paint above a
    // fixed layer that stays inside them, and the body scroll-lock shifts the
    // sticky header off screen.
    document.body.appendChild(this.host.nativeElement);
    document.documentElement.classList.add('summary-dialog-open');
    this.previouslyFocused = document.activeElement as HTMLElement | null;
    queueMicrotask(() => this.dialogRef()?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) {
      document.documentElement.classList.remove('summary-dialog-open');
    }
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
