import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { DocumentScrollbarService } from '../../../core/services/document-scrollbar.service';

@Component({
  selector: 'app-document-scrollbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #rail
      class="document-scrollbar"
      [class.document-scrollbar--visible]="scrollbar.visible()"
      aria-hidden="true"
      (pointerdown)="onRailPointerDown($event)"
    >
      <div
        #thumb
        class="document-scrollbar__thumb"
        [style.height.px]="scrollbar.thumbHeightPx()"
        [style.transform]="'translate3d(0, ' + scrollbar.thumbOffsetPx() + 'px, 0)'"
        (pointerdown)="onThumbPointerDown($event)"
        (pointermove)="onThumbPointerMove($event)"
        (pointerup)="onThumbPointerUp($event)"
        (pointercancel)="onThumbPointerUp($event)"
      ></div>
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class DocumentScrollbarComponent implements AfterViewInit {
  readonly scrollbar = inject(DocumentScrollbarService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly railRef = viewChild.required<ElementRef<HTMLElement>>('rail');
  private readonly thumbRef = viewChild.required<ElementRef<HTMLElement>>('thumb');

  ngAfterViewInit(): void {
    this.scrollbar.start();
    this.destroyRef.onDestroy(() => this.scrollbar.stop());
  }

  onThumbPointerDown(event: PointerEvent): void {
    this.scrollbar.onThumbPointerDown(
      event,
      this.thumbRef().nativeElement,
      this.railRef().nativeElement,
    );
  }

  onThumbPointerMove(event: PointerEvent): void {
    this.scrollbar.onThumbPointerMove(event, this.railRef().nativeElement);
  }

  onThumbPointerUp(event: PointerEvent): void {
    this.scrollbar.onThumbPointerUp(
      event,
      this.thumbRef().nativeElement,
      this.railRef().nativeElement,
    );
  }

  onRailPointerDown(event: PointerEvent): void {
    this.scrollbar.onRailPointerDown(event, this.railRef().nativeElement);
  }
}
