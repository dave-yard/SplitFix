import { Injectable, signal } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import {
  resendSignupConfirmation,
  sendMagicLink,
  sendPasswordRecoveryEmail,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  updatePassword,
} from '../../services/authService';
import {
  getSupabaseClient,
  getSupabaseConfigurationError,
} from '../../lib/supabase';

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Ein unerwarteter Fehler ist aufgetreten.';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly session = signal<Session | null>(null);
  readonly isLoading = signal(true);
  readonly isPasswordRecovery = signal(false);
  readonly configurationError = signal(getSupabaseConfigurationError());
  readonly initializationError = signal<string | null>(null);
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.initialize();
  }

  private async initialize(): Promise<void> {
    if (this.configurationError()) {
      this.isLoading.set(false);
      return;
    }

    try {
      const client = getSupabaseClient();
      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((event, session) => {
        this.session.set(session);
        if (event === 'PASSWORD_RECOVERY') {
          this.isPasswordRecovery.set(true);
        } else if (event === 'SIGNED_OUT') {
          this.isPasswordRecovery.set(false);
        }
        this.isLoading.set(false);
      });

      const { data, error } = await client.auth.getSession();
      if (error) {
        throw error;
      }
      this.session.set(data.session);
    } catch (error) {
      this.initializationError.set(errorText(error));
    } finally {
      this.isLoading.set(false);
    }
  }

  signIn(email: string, password: string): Promise<void> {
    return signInWithPassword(email, password);
  }

  signUp(
    email: string,
    password: string,
    displayName: string,
  ): Promise<{ needsEmailConfirmation: boolean }> {
    return signUpWithPassword(email, password, displayName);
  }

  resendConfirmation(email: string): Promise<void> {
    return resendSignupConfirmation(email);
  }

  sendMagicLink(email: string): Promise<void> {
    return sendMagicLink(email);
  }

  sendRecoveryEmail(email: string): Promise<void> {
    return sendPasswordRecoveryEmail(email);
  }

  setPassword(password: string): Promise<void> {
    return updatePassword(password).then(() => {
      this.isPasswordRecovery.set(false);
    });
  }

  async setDisplayName(displayName: string): Promise<void> {
    const { setMyDisplayName } = await import('../../services/groupService');
    await setMyDisplayName(displayName);
  }

  logout(): Promise<void> {
    return signOut();
  }
}
