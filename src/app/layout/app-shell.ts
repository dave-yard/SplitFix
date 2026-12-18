import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { ButtonComponent } from '../components/button/button';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ButtonComponent],
  template: `
    <header class="app-header">
      <a class="wordmark" routerLink="/">Kostenteiler</a>
      <nav aria-label="Hauptnavigation">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Gruppen</a>
        <a routerLink="/contacts" routerLinkActive="active">Kontakte</a>
      </nav>
      <app-button (click)="logout()">Abmelden</app-button>
    </header>
    <main class="page-container">
      <router-outlet />
    </main>
  `,
})
export class AppShell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/auth');
  }
}
