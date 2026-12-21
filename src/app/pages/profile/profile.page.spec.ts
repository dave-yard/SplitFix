import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../auth/auth.service';
import { ProfilePage } from './profile.page';

describe('ProfilePage', () => {
  function setup() {
    const auth = {
      session: signal({ user: { user_metadata: { display_name: 'Alex' } } }),
      setDisplayName: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [{ provide: AuthService, useValue: auth }],
    });
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    return { fixture, auth };
  }

  afterEach(() => {
    localStorage.removeItem('splitfix-theme');
    document.documentElement.removeAttribute('data-theme');
  });

  it('shows the current name and switches the theme', async () => {
    const { fixture } = setup();
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLInputElement>('#profile-name')!.value).toBe('Alex');
    const selector = root.querySelector<HTMLSelectElement>('#theme-select')!;
    expect(selector.value).toBe('teal');
    selector.value = 'zelda-gold';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(document.documentElement.dataset['theme']).toBe('zelda-gold');
    expect(localStorage.getItem('splitfix-theme')).toBe('zelda-gold');
  });

  it('saves a trimmed profile name and reports failures', async () => {
    const { fixture, auth } = setup();
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector<HTMLInputElement>('#profile-name')!;
    input.value = '  Neuer Name  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(auth.setDisplayName).toHaveBeenCalledWith('Neuer Name');
    expect(root.querySelector('[role="status"]')?.textContent).toContain('gespeichert');

    auth.setDisplayName.mockRejectedValueOnce(new Error('Netzwerkfehler'));
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Netzwerkfehler');
  });
});
