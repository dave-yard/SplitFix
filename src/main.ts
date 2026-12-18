import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

interface SupabaseRuntimeConfig {
  url?: unknown;
  publishableKey?: unknown;
}

declare global {
  var __SPLITFIX_SUPABASE_CONFIG__:
    | { url: string; publishableKey: string }
    | undefined;
}

async function loadSupabaseConfiguration(): Promise<void> {
  try {
    const response = await fetch(
      new URL('supabase-config.json', document.baseURI),
    );
    if (response.status === 404) {
      return;
    }
    if (!response.ok) {
      throw new Error(`Supabase-Konfiguration: HTTP ${response.status}`);
    }

    const config: SupabaseRuntimeConfig = await response.json();
    if (
      typeof config.url !== 'string' ||
      typeof config.publishableKey !== 'string'
    ) {
      throw new Error(
        'public/supabase-config.json muss "url" und "publishableKey" enthalten.',
      );
    }

    globalThis.__SPLITFIX_SUPABASE_CONFIG__ = {
      url: config.url,
      publishableKey: config.publishableKey,
    };
  } catch (error) {
    console.error('Die Supabase-Konfiguration konnte nicht geladen werden.', error);
  }
}

async function startApplication(): Promise<void> {
  registerLocaleData(localeDe, 'de-DE');
  await loadSupabaseConfiguration();
  await bootstrapApplication(App, appConfig);
}

void startApplication().catch((error: unknown) => {
  console.error('Die Angular-Anwendung konnte nicht gestartet werden.', error);
});
