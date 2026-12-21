import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service';
import { ProfilePage } from '../pages/profile/profile.page';
import { AppShell } from './app-shell';

describe('AppShell', () => {
  function setup() {
    const auth = {
      session: signal({ user: { user_metadata: { display_name: 'Alex' } } }),
      logout: vi.fn().mockResolvedValue(undefined),
      setDisplayName: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      imports: [AppShell],
      providers: [provideRouter([{ path: 'profile', component: ProfilePage }]), { provide: AuthService, useValue: auth }],
    });
    const fixture = TestBed.createComponent(AppShell);
    fixture.detectChanges();
    return { fixture, auth };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('splitfix-theme');
    document.documentElement.removeAttribute('data-theme');
  });

  it('opens the SplitFix navigation and closes it with Escape or an outside click', () => {
    const { fixture } = setup();
    const root: HTMLElement = fixture.nativeElement;
    const trigger = root.querySelector<HTMLButtonElement>('.header-nav button')!;
    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('#navigation-menu')?.textContent).toContain('Gruppen');
    expect(root.querySelector('#navigation-menu')?.textContent).toContain('Kontakte');
    expect(root.querySelector('#navigation-menu')?.textContent).toContain('Profil');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(root.querySelector('#navigation-menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the profile page from the SplitFix menu', async () => {
    const { fixture } = setup();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.header-nav button')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLAnchorElement>('a[href="/profile"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('app-profile h1')?.textContent).toContain('Profil');
    expect(root.querySelector('#navigation-menu')).toBeNull();
  });

  it('keeps logout accessible with an icon and signs out', async () => {
    const { fixture, auth } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button[aria-label="Abmelden"]');
    expect(button.querySelector('svg')).not.toBeNull();
    button.click();
    await fixture.whenStable();
    expect(auth.logout).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('/auth');
  });
});
