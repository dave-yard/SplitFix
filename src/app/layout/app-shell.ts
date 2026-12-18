import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { ButtonComponent } from '../components/button/button';
import { ThemeService } from '../theme.service';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ButtonComponent],
  template: `
    <header class="app-header">
      <a class="wordmark" routerLink="/">SplitFix</a>
      <nav aria-label="Hauptnavigation">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"
          >Gruppen</a
        >
        <a routerLink="/contacts" routerLinkActive="active">Kontakte</a>
      </nav>
      <label class="sr-only" for="theme-select">Farbschema</label>
      <select #themeSelect id="theme-select" class="theme-select" aria-label="Farbschema"
        [value]="theme.theme()" (change)="theme.setTheme(themeSelect.value)">
        <option value="teal">Teal</option>
        <option value="dvag">DVAG</option>
        <option value="zelda">Zelda</option>
      </select>
      <app-button (click)="logout()">Abmelden</app-button>
    </header>
    <main class="page-container">
      <router-outlet />
    </main>
  `,
})
export class AppShell {
  readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/auth');
  }
}
