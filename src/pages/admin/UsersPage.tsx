import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Pencil, Power, RefreshCw, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { adminUsers, friendlyError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { isValidUsername, normalizeUsername, validatePassword } from '../../lib/shared';
import type { Profile, Role } from '../../lib/types';
import { ConfirmDialog, EmptyState, LoadingBlock, Modal, Spinner, useToast } from '../../components/ui';

/** Erzeugt ein starkes Zufallspasswort (kryptografisch sicher). */
export function generatePassword(length = 16): string {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!$%&*?+-#'];
  const all = sets.join('');
  const rand = new Uint32Array(length);
  crypto.getRandomValues(rand);
  const chars = Array.from(rand, (r, i) => (i < sets.length ? sets[i][r % sets[i].length] : all[r % all.length]));
  // mischen
  const shuffle = new Uint32Array(chars.length);
  crypto.getRandomValues(shuffle);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffle[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function PasswordField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="field-label">Passwort *</label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input type={show ? 'text' : 'password'} className={`field-input pr-10 ${error ? 'invalid' : ''}`} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" />
          <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-night-800" onClick={() => setShow((s) => !s)} aria-label="Passwort anzeigen">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            onChange(generatePassword());
            setShow(true);
          }}
        >
          <RefreshCw className="h-4 w-4" /> Erzeugen
        </button>
      </div>
      {error ? <p className="field-error">{error}</p> : <p className="field-hint">Mind. 10 Zeichen, drei Zeichenarten. Teile das Passwort der Person persönlich mit.</p>}
    </div>
  );
}

type EditState = { mode: 'create' } | { mode: 'edit'; user: Profile } | { mode: 'password'; user: Profile } | null;

export function UsersPage() {
  const toast = useToast();
  const { profile: me } = useAuth();
  const [users, setUsers] = useState<Profile[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditState>(null);
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'toggle'; user: Profile } | null>(null);
  const [busy, setBusy] = useState(false);

  // Formularzustand
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminUsers.list();
      setUsers(res.users);
      setLoadError(null);
    } catch (e) {
      setLoadError(friendlyError(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function open(state: EditState) {
    setFormError(null);
    setPassword('');
    if (state?.mode === 'edit') {
      setFirstName(state.user.first_name);
      setLastName(state.user.last_name);
      setRole(state.user.role);
    } else if (state?.mode === 'create') {
      setUsername('');
      setFirstName('');
      setLastName('');
      setRole('user');
      setPassword(generatePassword());
    }
    setEdit(state);
  }

  async function save() {
    if (!edit) return;
    setFormError(null);
    try {
      if (edit.mode === 'create' || edit.mode === 'edit') {
        if (firstName.trim().length < 2 || lastName.trim().length < 2) return setFormError('Bitte vollständigen Vor- und Nachnamen angeben.');
      }
      if (edit.mode === 'create') {
        if (!isValidUsername(username)) return setFormError('Benutzername: 3–32 Zeichen, nur Kleinbuchstaben, Ziffern, Punkt, Bindestrich, Unterstrich.');
        const pw = validatePassword(password);
        if (pw) return setFormError(pw);
        setBusy(true);
        await adminUsers.create({ username: normalizeUsername(username), password, first_name: firstName, last_name: lastName, role });
        toast.success('Benutzer angelegt', `${firstName} ${lastName} kann sich jetzt mit „${normalizeUsername(username)}“ anmelden.`);
      } else if (edit.mode === 'edit') {
        setBusy(true);
        await adminUsers.update({ id: edit.user.id, first_name: firstName, last_name: lastName, role });
        toast.success('Benutzer gespeichert');
      } else if (edit.mode === 'password') {
        const pw = validatePassword(password);
        if (pw) return setFormError(pw);
        setBusy(true);
        await adminUsers.resetPassword(edit.user.id, password);
        toast.success('Passwort zurückgesetzt', `Neues Passwort für ${edit.user.username} ist aktiv.`);
      }
      setEdit(null);
      await load();
    } catch (e) {
      setFormError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function runConfirm() {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === 'delete') {
        await adminUsers.remove(confirm.user.id);
        toast.success('Benutzer gelöscht');
      } else {
        await adminUsers.setActive(confirm.user.id, !confirm.user.active);
        toast.success(confirm.user.active ? 'Benutzer deaktiviert' : 'Benutzer aktiviert');
      }
      setConfirm(null);
      await load();
    } catch (e) {
      toast.error('Aktion fehlgeschlagen', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel-light overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="card-title">Benutzer</h2>
          <p className="text-sm text-slate-500">Konten werden ausschließlich hier angelegt – eine öffentliche Registrierung gibt es nicht.</p>
        </div>
        <button className="btn-primary" onClick={() => open({ mode: 'create' })}>
          <UserPlus className="h-4 w-4" /> Benutzer anlegen
        </button>
      </div>

      {loadError ? (
        <div className="p-5 text-sm text-red-600">{loadError}</div>
      ) : !users ? (
        <LoadingBlock />
      ) : users.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="Noch keine Benutzer" />
      ) : (
        <div className="overflow-x-auto">
          <table className="table-clean table-stack sm:min-w-[720px]">
            <thead>
              <tr>
                <th>Name</th>
                <th>Benutzername</th>
                <th>Rolle</th>
                <th>Status</th>
                <th>Letzte Anmeldung</th>
                <th className="text-right">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.active ? '' : 'opacity-60'}>
                  <td data-label="Name" className="font-medium text-night-900">
                    {u.first_name} {u.last_name}
                    {u.id === me?.id && <span className="ml-2 chip bg-ice-100 text-night-700">Du</span>}
                  </td>
                  <td data-label="Benutzername" className="font-mono text-xs">{u.username}</td>
                  <td data-label="Rolle">
                    {u.role === 'admin' ? (
                      <span className="chip bg-night-800 text-white">
                        <Shield className="h-3 w-3" /> Administrator
                      </span>
                    ) : (
                      <span className="chip bg-slate-100 text-slate-700">Benutzer</span>
                    )}
                  </td>
                  <td data-label="Status">{u.active ? <span className="chip bg-emerald-50 text-emerald-700">Aktiv</span> : <span className="chip bg-slate-100 text-slate-500">Deaktiviert</span>}</td>
                  <td data-label="Letzte Anmeldung" className="text-xs text-slate-500">
                    {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' }) : 'noch nie'}
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <button className="btn-ghost btn-sm" onClick={() => open({ mode: 'edit', user: u })} title="Bearbeiten">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button className="btn-ghost btn-sm" onClick={() => open({ mode: 'password', user: u })} title="Passwort zurücksetzen">
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>
                      {u.id !== me?.id && (
                        <>
                          <button className="btn-ghost btn-sm" onClick={() => setConfirm({ kind: 'toggle', user: u })} title={u.active ? 'Deaktivieren' : 'Aktivieren'}>
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button className="btn-ghost btn-sm text-red-600 hover:bg-red-50" onClick={() => setConfirm({ kind: 'delete', user: u })} title="Löschen">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(edit)}
        onClose={() => !busy && setEdit(null)}
        title={edit?.mode === 'create' ? 'Benutzer anlegen' : edit?.mode === 'edit' ? 'Benutzer bearbeiten' : 'Passwort zurücksetzen'}
        subtitle={edit && edit.mode !== 'create' ? `${edit.user.first_name} ${edit.user.last_name} (${edit.user.username})` : undefined}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setEdit(null)} disabled={busy}>
              Abbrechen
            </button>
            <button className="btn-primary" onClick={save} disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />} Speichern
            </button>
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {edit?.mode === 'create' && (
            <div>
              <label className="field-label">Benutzername *</label>
              <input className="field-input" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} autoCapitalize="none" placeholder="z. B. sven.halder" />
              <p className="field-hint">Wird zur Anmeldung verwendet und kann später nicht geändert werden.</p>
            </div>
          )}
          {edit?.mode !== 'password' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="field-label">Vorname *</label>
                  <input className="field-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Nachname *</label>
                  <input className="field-input" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="field-label">Rolle *</label>
                <select className="field-input" value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={edit?.mode === 'edit' && edit.user.id === me?.id}>
                  <option value="user">Benutzer – Kalender sehen, eigene Einträge verwalten</option>
                  <option value="admin">Administrator – volle Verwaltung</option>
                </select>
              </div>
            </>
          )}
          {(edit?.mode === 'create' || edit?.mode === 'password') && <PasswordField value={password} onChange={setPassword} />}
          {formError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        danger={confirm?.kind === 'delete' || Boolean(confirm?.user.active)}
        busy={busy}
        title={confirm?.kind === 'delete' ? 'Benutzer endgültig löschen?' : confirm?.user.active ? 'Benutzer deaktivieren?' : 'Benutzer aktivieren?'}
        confirmLabel={confirm?.kind === 'delete' ? 'Endgültig löschen' : confirm?.user.active ? 'Deaktivieren' : 'Aktivieren'}
        onCancel={() => setConfirm(null)}
        onConfirm={runConfirm}
        message={
          confirm?.kind === 'delete' ? (
            <>
              <strong>
                {confirm.user.first_name} {confirm.user.last_name}
              </strong>{' '}
              wird dauerhaft gelöscht. Von dieser Person erstellte Aufenthalte bleiben erhalten. Alternativ kannst du das Konto nur deaktivieren.
            </>
          ) : confirm?.user.active ? (
            <>Die Person kann sich danach nicht mehr anmelden. Bestehende Einträge bleiben erhalten. Du kannst das Konto jederzeit wieder aktivieren.</>
          ) : (
            <>Die Person kann sich danach wieder anmelden.</>
          )
        }
      />
    </section>
  );
}
