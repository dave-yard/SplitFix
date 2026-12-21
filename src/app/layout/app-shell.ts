import { Component, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { getActionErrorMessage } from '../../lib/errorMessage';
import { AuthService } from '../auth/auth.service';
import { ButtonComponent } from '../components/button/button';
import { ThemeService } from '../theme.service';

@Component({
  selector: 'app-shell',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, ButtonComponent],
  templateUrl: './app-shell.html',
})
export class AppShell {
  readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  @ViewChild('header') private header?: ElementRef<HTMLElement>;
  @ViewChild('navigationTrigger') private navigationTrigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('profileTrigger') private profileTrigger?: ElementRef<HTMLButtonElement>;

  readonly openMenu = signal<'navigation' | 'profile' | null>(null);
  readonly savingProfile = signal(false);
  readonly profileError = signal('');
  readonly profileMessage = signal('');
  readonly logoutError = signal('');
  profileName = '';

  toggleMenu(menu: 'navigation' | 'profile'): void {
    if (this.openMenu() === menu) {
      this.openMenu.set(null);
      return;
    }
    if (menu === 'profile') {
      const name: unknown = this.auth.session()?.user.user_metadata?.['display_name'];
      this.profileName = typeof name === 'string' ? name : '';
      this.profileError.set('');
      this.profileMessage.set('');
    }
    this.openMenu.set(menu);
  }

  @HostListener('document:click', ['$event'])
  closeMenuOnOutsideClick(event: MouseEvent): void {
    if (event.target instanceof Node && !this.header?.nativeElement.contains(event.target)) {
      this.openMenu.set(null);
    }
  }

  @HostListener('document:keydown.escape')
  closeMenuOnEscape(): void {
    const menu = this.openMenu();
    if (!menu) return;
    this.openMenu.set(null);
    (menu === 'navigation' ? this.navigationTrigger : this.profileTrigger)?.nativeElement.focus();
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

  async logout(): Promise<void> {
    this.logoutError.set('');
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/auth');
    } catch (error) {
      this.logoutError.set(getActionErrorMessage(error));
    }
  }
}
