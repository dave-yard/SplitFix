import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { getActionErrorMessage } from '../../../lib/errorMessage';
import { AuthService } from '../../auth/auth.service';
import { ButtonComponent } from '../../components/button/button';
import { ThemeService } from '../../theme.service';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, ButtonComponent],
  templateUrl: './profile.page.html',
})
export class ProfilePage {
  private readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly savingProfile = signal(false);
  readonly profileError = signal('');
  readonly profileMessage = signal('');
  profileName = this.currentDisplayName();

  private currentDisplayName(): string {
    const name: unknown = this.auth.session()?.user.user_metadata?.['display_name'];
    return typeof name === 'string' ? name : '';
  }

  async saveProfileName(): Promise<void> {
    const name = this.profileName.trim();
    if (!name || name.length > 80) {
      this.profileError.set('Der Anzeigename muss zwischen 1 und 80 Zeichen lang sein.');
      return;
    }
    this.savingProfile.set(true);
    this.profileError.set('');
    this.profileMessage.set('');
    try {
      await this.auth.setDisplayName(name);
      this.profileName = name;
      this.profileMessage.set('Anzeigename gespeichert.');
    } catch (error) {
      this.profileError.set(`Der Name konnte nicht vollständig gespeichert werden. Bitte erneut versuchen. ${getActionErrorMessage(error)}`);
    } finally {
      this.savingProfile.set(false);
    }
  }
}
