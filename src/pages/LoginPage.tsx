import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Mountain, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { getRememberMe, isConfigured } from '../lib/supabase';
import { Background } from '../components/Background';
import { Spinner } from '../components/ui';

export function LoginPage() {
  const { signIn, logoutReason } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(getRememberMe());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(username, password, remember);
    } catch (err) {
      setError((err as Error).message);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <Background name="login" intensity="light" />
      <div className="w-full max-w-md animate-rise">
        <div className="mb-8 text-center text-white">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/30 backdrop-blur">
            <Mountain className="h-8 w-8" />
          </div>
          <p className="eyebrow text-ice-200">Ferienwohnung · Graubünden</p>
          <h1 className="mt-2 font-display text-6xl font-semibold tracking-wide drop-shadow-lg">Davos</h1>
          <p className="mt-2 text-sm text-ice-100/80">Privater Belegungskalender</p>
        </div>

        <form onSubmit={submit} className="glass rounded-[28px] p-6 sm:p-8" noValidate>
          {!isConfigured && (
            <div className="mb-5 rounded-2xl bg-amber-500/90 p-3 text-sm text-white">
              Die Verbindung zur Datenbank ist noch nicht eingerichtet (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY fehlen). Siehe README.
            </div>
          )}
          {logoutReason && !error && <div className="mb-5 rounded-2xl bg-white/15 p-3 text-sm text-ice-50 ring-1 ring-white/20">{logoutReason}</div>}

          <label className="mb-1.5 block text-sm font-medium text-ice-100" htmlFor="login-user">
            Benutzername
          </label>
          <div className="relative mb-4">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-ice-200/70" />
            <input
              id="login-user"
              className="dark-input pl-11"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Dein Benutzername"
              required
              autoFocus
            />
          </div>

          <label className="mb-1.5 block text-sm font-medium text-ice-100" htmlFor="login-pw">
            Passwort
          </label>
          <div className="relative mb-4">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-ice-200/70" />
            <input
              id="login-pw"
              className="dark-input pl-11 pr-12"
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
              required
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-ice-200 transition hover:bg-white/10 hover:text-white"
              onClick={() => setShowPw((s) => !s)}
              aria-label={showPw ? 'Passwort verbergen' : 'Passwort anzeigen'}
              aria-pressed={showPw}
            >
              {showPw ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
            </button>
          </div>

          <label className="mb-6 flex cursor-pointer items-center gap-2.5 text-sm text-ice-100">
            <input type="checkbox" className="h-4 w-4 rounded accent-ice-300" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Angemeldet bleiben
          </label>

          {error && (
            <div className="mb-5 animate-fade-in rounded-2xl bg-red-500/85 px-4 py-3 text-sm font-medium text-white shadow-lg" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn-ice w-full py-3 text-base" disabled={busy || !isConfigured}>
            {busy ? <Spinner className="h-5 w-5" label="Anmelden …" /> : 'Anmelden'}
          </button>
          <p className="mt-5 text-center text-xs text-ice-200/70">Zugang nur für eingeladene Personen. Konten vergibt der Administrator.</p>
        </form>
      </div>
    </div>
  );
}
