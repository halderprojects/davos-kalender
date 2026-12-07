import { createClient, type SupportedStorage } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? '';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';
export const USERNAME_DOMAIN = (import.meta.env.VITE_USERNAME_EMAIL_DOMAIN || 'benutzer.davos.local').toLowerCase();
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

const REMEMBER_KEY = 'davos.rememberMe';

export function setRememberMe(remember: boolean) {
  try {
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
  } catch {
    /* Privatmodus */
  }
}

export function getRememberMe(): boolean {
  try {
    return localStorage.getItem(REMEMBER_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * "Angemeldet bleiben": Mit Haken wird die Sitzung im localStorage gespeichert (bleibt nach
 * Schließen des Browsers erhalten), sonst nur im sessionStorage (endet mit dem Tab/Browser).
 * Das Login selbst prüft immer der Supabase-Server – im Browser liegen keine Passwörter.
 */
const sessionAwareStorage: SupportedStorage = {
  getItem(key) {
    try {
      return (getRememberMe() ? localStorage : sessionStorage).getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      (getRememberMe() ? localStorage : sessionStorage).setItem(key, value);
    } catch {
      /* ignorieren */
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      /* ignorieren */
    }
  },
};

export const supabase = createClient(SUPABASE_URL || 'https://nicht-konfiguriert.supabase.co', SUPABASE_KEY || 'missing', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: sessionAwareStorage,
    storageKey: 'davos-kalender-auth',
  },
  realtime: { params: { eventsPerSecond: 5 } },
});

export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${USERNAME_DOMAIN}`;
}
