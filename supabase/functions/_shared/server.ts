// Gemeinsame Server-Hilfen für alle Edge Functions (Deno).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

/**
 * Erlaubte Herkunft (CORS). Als Secret ALLOWED_ORIGINS hinterlegen, z. B.
 * "https://deinname.github.io,http://localhost:5173". Ohne Angabe werden alle Origins
 * akzeptiert – die eigentliche Absicherung erfolgt trotzdem über das Login-Token.
 */
function allowedOrigin(req: Request): string {
  const origin = req.headers.get('origin') ?? '';
  const list = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return origin || '*';
  return list.includes(origin) ? origin : list[0];
}

export function corsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Secret Key (neu: SUPABASE_SECRET_KEYS, alt: SUPABASE_SERVICE_ROLE_KEY). */
function secretKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed.default) return parsed.default;
      const first = Object.values(parsed)[0];
      if (first) return first;
    } catch {
      /* fällt auf den alten Schlüssel zurück */
    }
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!legacy) throw new HttpError(500, 'Server ist nicht konfiguriert (Secret Key fehlt).');
  return legacy;
}

let adminClient: SupabaseClient | null = null;
export function admin(): SupabaseClient {
  if (!adminClient) {
    adminClient = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminClient;
}

export interface Caller {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  role: 'admin' | 'user';
}

/** Prüft das Login-Token des Aufrufers und lädt sein aktives Profil. */
export async function requireCaller(req: Request): Promise<Caller> {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Nicht angemeldet.');
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Sitzung ungültig oder abgelaufen. Bitte erneut anmelden.');
  const { data: profile, error: pErr } = await admin()
    .from('profiles')
    .select('id, username, first_name, last_name, role, active')
    .eq('id', data.user.id)
    .maybeSingle();
  if (pErr) throw new HttpError(500, 'Profil konnte nicht geladen werden.');
  if (!profile || !profile.active) throw new HttpError(403, 'Dieses Konto ist nicht freigeschaltet.');
  return { id: profile.id, username: profile.username, firstName: profile.first_name, lastName: profile.last_name, role: profile.role };
}

export function requireAdmin(caller: Caller): void {
  if (caller.role !== 'admin') throw new HttpError(403, 'Nur Administratoren dürfen diese Aktion ausführen.');
}

/** Standard-Handler mit CORS, JSON-Parsing und einheitlicher Fehlerbehandlung. */
export function serve(handler: (req: Request, body: Record<string, unknown>) => Promise<Response>): void {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
    if (req.method !== 'POST') return json(req, { error: 'Nur POST erlaubt.' }, 405);
    try {
      const text = await req.text();
      if (text.length > 50_000) throw new HttpError(413, 'Anfrage zu groß.');
      const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      return await handler(req, body);
    } catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
      if (e instanceof SyntaxError) return json(req, { error: 'Ungültige Anfrage.' }, 400);
      console.error(e);
      return json(req, { error: 'Interner Serverfehler.' }, 500);
    }
  });
}

export function str(body: Record<string, unknown>, key: string, required = true): string {
  const v = body[key];
  if (typeof v === 'string') return v;
  if (!required && (v === undefined || v === null)) return '';
  throw new HttpError(400, `Feld "${key}" fehlt oder ist ungültig.`);
}

export function usernameDomain(): string {
  return (Deno.env.get('USERNAME_EMAIL_DOMAIN') ?? 'benutzer.davos.local').toLowerCase();
}
