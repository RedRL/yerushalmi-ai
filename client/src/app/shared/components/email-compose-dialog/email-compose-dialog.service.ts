import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class EmailComposeDialogService {
  private readonly addressState = signal<string | null>(null);
  private readonly placementState = signal<'footer' | 'contact_section' | 'terms' | 'privacy'>('footer');
  readonly address = this.addressState.asReadonly();
  readonly placement = this.placementState.asReadonly();

  open(address: string, placement: 'footer' | 'contact_section' | 'terms' | 'privacy' = 'footer'): void {
    this.placementState.set(placement);
    this.addressState.set(address);
  }

  close(): void {
    this.addressState.set(null);
  }
}
