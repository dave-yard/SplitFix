import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { AppShell } from './app-shell';

describe('AppShell', () => {
  afterEach(() => {
    localStorage.removeItem('splitfix-theme');
    document.documentElement.removeAttribute('data-theme');
  });

  it('switches the theme through the header selector', () => {
    localStorage.removeItem('splitfix-theme');
    TestBed.configureTestingModule({
      imports: [AppShell],
      providers: [provideRouter([]), { provide: AuthService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(AppShell);
    fixture.detectChanges();

    const selector: HTMLSelectElement = fixture.nativeElement.querySelector('#theme-select');
    expect(selector.value).toBe('teal');
    selector.value = 'dvag';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(document.documentElement.dataset['theme']).toBe('dvag');
    expect(localStorage.getItem('splitfix-theme')).toBe('dvag');
  });
});
