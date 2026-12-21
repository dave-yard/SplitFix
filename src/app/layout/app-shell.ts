import { Component, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { getActionErrorMessage } from '../../lib/errorMessage';
import { AuthService } from '../auth/auth.service';
import { ButtonComponent } from '../components/button/button';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ButtonComponent],
  templateUrl: './app-shell.html',
})
export class AppShell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  @ViewChild('header') private header?: ElementRef<HTMLElement>;
  @ViewChild('navigationTrigger') private navigationTrigger?: ElementRef<HTMLButtonElement>;
  readonly openMenu = signal(false);
  readonly logoutError = signal('');

  @HostListener('document:click', ['$event'])
  closeMenuOnOutsideClick(event: MouseEvent): void {
    if (event.target instanceof Node && !this.header?.nativeElement.contains(event.target)) {
      this.openMenu.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  closeMenuOnEscape(): void {
    if (!this.openMenu()) return;
    this.openMenu.set(false);
    this.navigationTrigger?.nativeElement.focus();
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
