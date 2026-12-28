import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import {
  localizedLengthDuration,
  localizedLengthUseCase,
  localizedOptionLabel,
  type LengthOption,
} from '../../../../core/config/pricing.config';
import { CurrencyService } from '../../../../core/i18n/currency.service';
import { LocaleService } from '../../../../core/i18n/locale.service';

@Component({
  selector: 'app-length-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './length-choice.component.html',
  styleUrl: './length-choice.component.scss',
})
export class LengthChoiceComponent {
  readonly i18n = inject(LocaleService);
  readonly money = inject(CurrencyService);

  readonly options = input.required<readonly LengthOption[]>();
  readonly value = input('');
  readonly weddings = input(false);
  readonly premium = input(false);
  readonly songOnly = input(false);
  readonly selected = output<string>();

  label(option: LengthOption): string {
    return localizedOptionLabel(option, this.i18n.locale());
  }

  duration(option: LengthOption): string {
    return localizedLengthDuration(option, this.i18n.locale()).replace(
      /\d+(?:\.\d+)?–\d+(?:\.\d+)?/g,
      '\u2066$&\u2069',
    );
  }

  useCase(option: LengthOption): string {
    return localizedLengthUseCase(option, this.i18n.locale(), {
      weddings: this.weddings(),
      songOnly: this.songOnly(),
    });
  }

  choose(id: string): void {
    this.selected.emit(id);
  }
}
