import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getRememberMe, isConfigured, setRememberMe, supabase, usernameToEmail } from './supabase';
import { fetchOwnProfile, fetchSettings } from './api';
import { isValidUsername } from './shared';
import type { AppSettings, Profile } from './types';

interface AuthState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  settings: AppSettings | null;
  isAdmin: boolean;
  logoutReason: string | null;
  signIn: (username: string, password: string, remember: boolean) => Promise<void>;
  signOut: (reason?: string) => Promise<void>;
  reloadSettings: () => Promise<void>;
  reloadProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

function loginErrorMessage(err: { message?: string; status?: number; code?: string } | null): string {
  const msg = err?.message ?? '';
  if (err?.code === 'user_banned' || /banned/i.test(msg)) return 'Dieses Konto wurde deaktiviert. Bitte wende dich an den Administrator.';
  if (err?.status === 429 || /rate limit|too many/i.test(msg)) return 'Zu viele Anmeldeversuche. Bitte warte einige Minuten und versuche es erneut.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg) || (typeof navigator !== 'undefined' && !navigator.onLine))
    return 'Keine Verbindung zum Server. Bitte Internetverbindung prüfen.';
  if (/invalid login credentials|invalid_credentials|invalid grant/i.test(msg) || err?.status === 400)
    return 'Benutzername oder Passwort ist falsch.';
  return 'Die Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [logoutReason, setLogoutReason] = useState<string | null>(null);
  const manualSignOut = useRef(false);

  const signOut = useCallback(async (reason?: string) => {
    manualSignOut.current = true;
    setLogoutReason(reason ?? null);
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    setSession(null);
    setProfile(null);
    setSettings(null);
  }, []);

  const loadUserData = useCallback(
    async (s: Session | null) => {
      if (!s) {
        setProfile(null);
        setSettings(null);
        return;
      }
      try {
        const p = await fetchOwnProfile(s.user.id);
        if (!p || !p.active) {
          await signOut('Dieses Konto ist nicht (mehr) freigeschaltet. Bitte wende dich an den Administrator.');
          return;
        }
        setProfile(p);
        setSettings(await fetchSettings());
      } catch (e) {
        console.error(e);
        setLogoutReason('Die Benutzerdaten konnten nicht geladen werden. Bitte Verbindung prüfen.');
      }
    },
    [signOut],
  );

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      return;
    }
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await loadUserData(data.session);
      if (mounted) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        if (!manualSignOut.current) setLogoutReason('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.');
        manualSignOut.current = false;
        setSession(null);
        setProfile(null);
        setSettings(null);
      } else if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        setSession(s);
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadUserData]);

  // Automatische Abmeldung bei Inaktivität (wenn "Angemeldet bleiben" nicht gewählt wurde)
  useEffect(() => {
    if (!session || !settings || getRememberMe()) return;
    const timeoutMs = settings.session_timeout_minutes * 60_000;
    let last = Date.now();
    const bump = () => {
      last = Date.now();
    };
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - last > timeoutMs) {
        void signOut(`Du wurdest nach ${settings.session_timeout_minutes} Minuten ohne Aktivität automatisch abgemeldet.`);
      }
    }, 30_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      window.clearInterval(timer);
    };
  }, [session, settings, signOut]);

  const signIn = useCallback(
    async (username: string, password: string, remember: boolean) => {
      const u = username.trim().toLowerCase();
      if (!u || !password) throw new Error('Bitte Benutzername und Passwort eingeben.');
      if (!isValidUsername(u)) throw new Error('Benutzername oder Passwort ist falsch.');
      setRememberMe(remember);
      setLogoutReason(null);
      const { data, error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(u), password });
      if (error || !data.session) throw new Error(loginErrorMessage(error));
      setSession(data.session);
      const p = await fetchOwnProfile(data.session.user.id).catch(() => null);
      if (!p || !p.active) {
        await signOut();
        throw new Error('Dieses Konto ist nicht freigeschaltet. Bitte wende dich an den Administrator.');
      }
      setProfile(p);
      setSettings(await fetchSettings());
    },
    [signOut],
  );

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      profile,
      settings,
      isAdmin: profile?.role === 'admin',
      logoutReason,
      signIn,
      signOut,
      reloadSettings: async () => setSettings(await fetchSettings()),
      reloadProfile: async () => {
        if (session) setProfile(await fetchOwnProfile(session.user.id));
      },
    }),
    [loading, session, profile, settings, logoutReason, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth außerhalb des AuthProviders');
  return ctx;
}
