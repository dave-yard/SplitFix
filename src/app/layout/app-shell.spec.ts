import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service';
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
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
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

  it('shows the current name and switches the theme in the profile menu', async () => {
    const { fixture } = setup();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.header-profile > button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector<HTMLInputElement>('#profile-name')!.value).toBe('Alex');
    const selector = root.querySelector<HTMLSelectElement>('#theme-select')!;
    expect(selector.value).toBe('teal');
    selector.value = 'dvag';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(document.documentElement.dataset['theme']).toBe('dvag');
    expect(localStorage.getItem('splitfix-theme')).toBe('dvag');
  });

  it('saves a trimmed profile name and reports failures', async () => {
    const { fixture, auth } = setup();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.header-profile > button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const input = root.querySelector<HTMLInputElement>('#profile-name')!;
    input.value = '  Neuer Name  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('#profile-menu form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(auth.setDisplayName).toHaveBeenCalledWith('Neuer Name');
    expect(root.querySelector('#profile-menu [role="status"]')?.textContent).toContain('gespeichert');

    auth.setDisplayName.mockRejectedValueOnce(new Error('Netzwerkfehler'));
    root.querySelector<HTMLFormElement>('#profile-menu form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('#profile-menu [role="alert"]')?.textContent).toContain('Netzwerkfehler');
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
