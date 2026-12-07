/**
 * Edge Function "admin-users": Benutzerverwaltung – ausschließlich für Administratoren.
 * Aktionen: list, create, update, set_active, reset_password, delete
 *
 * Benutzer melden sich mit Benutzernamen an. Intern wird der Benutzername auf eine
 * synthetische Adresse "<benutzername>@<USERNAME_EMAIL_DOMAIN>" abgebildet, an die
 * niemals E-Mails gesendet werden. Öffentliche Registrierung ist im Dashboard deaktiviert;
 * zusätzlich sieht ein Konto ohne Profil per RLS keinerlei Daten.
 */
import { admin, HttpError, json, requireAdmin, requireCaller, serve, str, usernameDomain } from '../_shared/server.ts';
import { isValidUsername, normalizeName, normalizeUsername, validatePassword } from '../_shared/shared/names.ts';

const BAN_FOREVER = '876000h'; // ca. 100 Jahre

function validateRealName(first: string, last: string): { first: string; last: string } {
  const f = normalizeName(first);
  const l = normalizeName(last);
  if (f.length < 2 || l.length < 2 || f.length > 80 || l.length > 80) {
    throw new HttpError(400, 'Bitte vollständigen Vor- und Nachnamen (je mindestens 2 Zeichen) angeben.');
  }
  return { first: f, last: l };
}

function role(value: unknown): 'admin' | 'user' {
  if (value === 'admin' || value === 'user') return value;
  throw new HttpError(400, 'Ungültige Rolle.');
}

serve(async (req, body) => {
  const caller = await requireCaller(req);
  requireAdmin(caller);
  const db = admin();
  const action = str(body, 'action');

  switch (action) {
    case 'list': {
      const { data: profiles, error } = await db
        .from('profiles')
        .select('id, username, first_name, last_name, role, active, created_at')
        .order('last_name');
      if (error) throw new HttpError(500, 'Benutzer konnten nicht geladen werden.');
      const lastSignIn: Record<string, string | null> = {};
      for (let page = 1; page <= 10; page++) {
        const { data, error: e } = await db.auth.admin.listUsers({ page, perPage: 200 });
        if (e) break;
        for (const u of data.users) lastSignIn[u.id] = u.last_sign_in_at ?? null;
        if (data.users.length < 200) break;
      }
      return json(req, { users: (profiles ?? []).map((p) => ({ ...p, last_sign_in_at: lastSignIn[p.id] ?? null })) });
    }

    case 'create': {
      const username = normalizeUsername(str(body, 'username'));
      if (!isValidUsername(username)) {
        throw new HttpError(400, 'Benutzername: 3–32 Zeichen, nur Kleinbuchstaben, Ziffern, Punkt, Bindestrich oder Unterstrich.');
      }
      const password = str(body, 'password');
      const pwError = validatePassword(password);
      if (pwError) throw new HttpError(400, pwError);
      const { first, last } = validateRealName(str(body, 'first_name'), str(body, 'last_name'));
      const r = role(body.role);

      const { data: existing } = await db.from('profiles').select('id').eq('username', username).maybeSingle();
      if (existing) throw new HttpError(409, 'Dieser Benutzername ist bereits vergeben.');

      const { data: created, error } = await db.auth.admin.createUser({
        email: `${username}@${usernameDomain()}`,
        password,
        email_confirm: true,
        user_metadata: { username },
      });
      if (error || !created.user) {
        const msg = error?.message?.includes('already') ? 'Dieser Benutzername ist bereits vergeben.' : `Benutzer konnte nicht angelegt werden: ${error?.message ?? ''}`;
        throw new HttpError(400, msg);
      }
      const { error: pErr } = await db.from('profiles').insert({
        id: created.user.id,
        username,
        first_name: first,
        last_name: last,
        role: r,
        active: true,
      });
      if (pErr) {
        await db.auth.admin.deleteUser(created.user.id); // aufräumen
        throw new HttpError(400, `Profil konnte nicht angelegt werden: ${pErr.message}`);
      }
      return json(req, { ok: true, id: created.user.id });
    }

    case 'update': {
      const id = str(body, 'id');
      const { first, last } = validateRealName(str(body, 'first_name'), str(body, 'last_name'));
      const r = role(body.role);
      if (id === caller.id && r !== 'admin') throw new HttpError(400, 'Du kannst dir die Administratorrolle nicht selbst entziehen.');
      const { error } = await db.from('profiles').update({ first_name: first, last_name: last, role: r }).eq('id', id);
      if (error) throw new HttpError(400, error.message);
      return json(req, { ok: true });
    }

    case 'set_active': {
      const id = str(body, 'id');
      const active = body.active === true;
      if (id === caller.id && !active) throw new HttpError(400, 'Du kannst dein eigenes Konto nicht deaktivieren.');
      const { error } = await db.from('profiles').update({ active }).eq('id', id);
      if (error) throw new HttpError(400, error.message);
      // Zusätzlich auf Auth-Ebene sperren, damit keine neue Anmeldung möglich ist.
      const { error: banErr } = await db.auth.admin.updateUserById(id, { ban_duration: active ? 'none' : BAN_FOREVER });
      if (banErr) throw new HttpError(500, `Profil geändert, aber Sperre fehlgeschlagen: ${banErr.message}`);
      return json(req, { ok: true });
    }

    case 'reset_password': {
      const id = str(body, 'id');
      const password = str(body, 'password');
      const pwError = validatePassword(password);
      if (pwError) throw new HttpError(400, pwError);
      const { error } = await db.auth.admin.updateUserById(id, { password });
      if (error) throw new HttpError(400, `Passwort konnte nicht gesetzt werden: ${error.message}`);
      return json(req, { ok: true });
    }

    case 'delete': {
      const id = str(body, 'id');
      if (id === caller.id) throw new HttpError(400, 'Du kannst dein eigenes Konto nicht löschen.');
      // Erst Profil löschen (Trigger schützt den letzten Admin), dann Auth-Konto.
      const { error: pErr } = await db.from('profiles').delete().eq('id', id);
      if (pErr) throw new HttpError(400, pErr.message);
      const { error } = await db.auth.admin.deleteUser(id);
      if (error) throw new HttpError(500, `Profil gelöscht, Auth-Konto aber nicht: ${error.message}`);
      return json(req, { ok: true });
    }

    default:
      throw new HttpError(400, 'Unbekannte Aktion.');
  }
});
