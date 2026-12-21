import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export const THEMES = ['teal', 'dvag', 'zelda', 'zelda-gold'] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = 'splitfix-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly selectedTheme = signal<Theme>('teal');
  readonly theme = this.selectedTheme.asReadonly();

  constructor() {
    let savedTheme: string | null = null;
    try {
      savedTheme = this.document.defaultView?.localStorage.getItem(STORAGE_KEY) ?? null;
    } catch (error) {
      console.warn('Das gespeicherte Farbschema konnte nicht gelesen werden.', error);
    }
    this.applyTheme(THEMES.find((theme) => theme === savedTheme) ?? 'teal');
  }

  setTheme(value: string): void {
    const theme = THEMES.find((candidate) => candidate === value);
    if (!theme) {
      throw new Error(`Unbekanntes Farbschema: ${value}`);
    }
    this.applyTheme(theme);
    try {
      this.document.defaultView?.localStorage.setItem(STORAGE_KEY, theme);
    } catch (error) {
      console.warn('Das Farbschema konnte nicht gespeichert werden.', error);
    }
  }

  private applyTheme(theme: Theme): void {
    this.selectedTheme.set(theme);
    this.document.documentElement.dataset['theme'] = theme;
  }
}
