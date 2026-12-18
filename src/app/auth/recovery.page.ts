import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { ButtonComponent } from '../components/button/button';

@Component({
  selector: 'app-recovery-page',
  imports: [FormsModule, ButtonComponent],
  template: `
    <main class="auth-page">
      <section class="auth-card">
        <h1>Neues Passwort</h1>
        <p class="muted">Lege ein neues Passwort für dein Konto fest.</p>
        @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> }
        @if (message()) { <p class="notice" role="status">{{ message() }}</p> }
        <form (ngSubmit)="save()" #recoveryForm="ngForm">
          <label for="new-password">Neues Passwort</label>
          <input id="new-password" name="password" type="password"
            [(ngModel)]="password" required minlength="8" autocomplete="new-password" />
          <app-button variant="primary" type="submit" [fullWidth]="true"
            [disabled]="recoveryForm.invalid || busy()">Passwort speichern</app-button>
        </form>
      </section>
    </main>
  `,
})
export class RecoveryPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  password = '';

  async save(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.setPassword(this.password);
      this.message.set('Dein Passwort wurde aktualisiert.');
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Das Passwort konnte nicht gespeichert werden.');
    } finally {
      this.busy.set(false);
    }
  }
}
