import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { ButtonComponent } from '../components/button/button';

@Component({
  selector: 'app-recovery-page',
  imports: [FormsModule, ButtonComponent],
  templateUrl: './recovery.page.html',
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
