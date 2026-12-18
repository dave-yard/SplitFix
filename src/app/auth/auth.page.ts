import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { ButtonComponent } from '../components/button/button';

@Component({
  selector: 'app-auth-page',
  imports: [FormsModule, ButtonComponent],
  template: `
    <main class="auth-page">
      <section class="auth-card">
        <div class="brand-mark" aria-hidden="true">K</div>
        <p class="eyebrow">Gemeinsam den Überblick behalten</p>
        <h1>SplitFix</h1>
        <p class="muted">Melde dich an oder erstelle dein Konto.</p>

        @if (auth.configurationError()) {
          <p class="notice error" role="alert">{{ auth.configurationError() }}</p>
        } @else if (auth.initializationError()) {
          <p class="notice error" role="alert">{{ auth.initializationError() }}</p>
        }

        @if (message()) {
          <p class="notice" role="status">{{ message() }}</p>
        }
        @if (error()) {
          <p class="notice error" role="alert">{{ error() }}</p>
        }

        <form (ngSubmit)="submit()" #authForm="ngForm">
          @if (isRegistering()) {
            <label for="display-name">Anzeigename</label>
            <input
              id="display-name"
              name="displayName"
              [(ngModel)]="displayName"
              required
              maxlength="80"
              autocomplete="name"
            />
          }
          <label for="email">E-Mail-Adresse</label>
          <input
            id="email"
            name="email"
            type="email"
            [(ngModel)]="email"
            required
            autocomplete="email"
          />
          <label for="password">Passwort</label>
          <input
            id="password"
            name="password"
            type="password"
            [(ngModel)]="password"
            required
            autocomplete="current-password"
          />
          <app-button
            variant="primary"
            type="submit"
            [fullWidth]="true"
            [disabled]="authForm.invalid || busy() || !!auth.configurationError()"
          >
            {{ busy() ? 'Bitte warten ...' : isRegistering() ? 'Konto erstellen' : 'Anmelden' }}
          </app-button>
        </form>

        <app-button variant="text" (click)="toggleMode()">
          {{ isRegistering() ? 'Zur Anmeldung' : 'Noch kein Konto? Registrieren' }}
        </app-button>
        @if (!isRegistering()) {
          <app-button variant="text" (click)="sendMagicLink()" [disabled]="busy() || !email.trim()">
            Magic Link per E-Mail senden
          </app-button>
          <app-button variant="text" (click)="sendRecovery()" [disabled]="busy() || !email.trim()">
            Passwort vergessen?
          </app-button>
        }
      </section>
    </main>
  `,
})
export class AuthPage {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly busy = signal(false);
  readonly isRegistering = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  email = '';
  password = '';
  displayName = '';

  toggleMode(): void {
    this.isRegistering.update((value) => !value);
    this.error.set('');
    this.message.set('');
  }

  async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      if (this.isRegistering()) {
        const result = await this.auth.signUp(this.email.trim(), this.password, this.displayName);
        if (result.needsEmailConfirmation) {
          this.message.set('Bitte bestätige deine E-Mail-Adresse über den zugesandten Link.');
          return;
        }
      } else {
        await this.auth.signIn(this.email.trim(), this.password);
      }
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Die Anmeldung ist fehlgeschlagen.');
    } finally {
      this.busy.set(false);
    }
  }

  async sendMagicLink(): Promise<void> {
    await this.runEmailAction(
      () => this.auth.sendMagicLink(this.email.trim()),
      'Der Magic Link wurde per E-Mail versendet.',
    );
  }

  async sendRecovery(): Promise<void> {
    await this.runEmailAction(
      () => this.auth.sendRecoveryEmail(this.email.trim()),
      'Wenn ein Konto zu dieser Adresse existiert, wurde eine E-Mail versendet.',
    );
  }

  private async runEmailAction(action: () => Promise<void>, success: string): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await action();
      this.message.set(success);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Die Anfrage ist fehlgeschlagen.');
    } finally {
      this.busy.set(false);
    }
  }
}
