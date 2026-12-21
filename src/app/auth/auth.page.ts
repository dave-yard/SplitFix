import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { ButtonComponent } from '../components/button/button';

@Component({
  selector: 'app-auth-page',
  imports: [FormsModule, ButtonComponent],
  templateUrl: './auth.page.html',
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
