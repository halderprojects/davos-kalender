import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail, UserRound } from 'lucide-react';
import { fetchPrefs, fetchSelectableRecipients, friendlyError, savePrefs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { validatePassword } from '../lib/shared';
import type { NotificationPrefs, SelectableRecipient } from '../lib/types';
import { PageHeader } from '../components/Layout';
import { Alert, Spinner, Toggle, useToast } from '../components/ui';

export function AccountPage() {
  const toast = useToast();
  const { profile, settings, isAdmin } = useAuth();
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [recipients, setRecipients] = useState<SelectableRecipient[]>([]);
  const [prefsBusy, setPrefsBusy] = useState(false);
  const notifyAllowed = Boolean(settings?.email_enabled && (isAdmin || settings?.users_can_notify));

  useEffect(() => {
    if (!profile || !notifyAllowed) return;
    void (async () => {
      try {
        const [p, r] = await Promise.all([fetchPrefs(profile.id), fetchSelectableRecipients()]);
        setRecipients(r);
        setPrefs(p ?? { user_id: profile.id, notify_on_create: null, notify_on_update: null, notify_on_delete: null, attach_ics: null, preselected_recipient_ids: [] });
      } catch (e) {
        toast.error('Einstellungen konnten nicht geladen werden', friendlyError(e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, notifyAllowed]);

  async function changePassword() {
    const err = validatePassword(pw1);
    if (err) return toast.error('Passwort ungültig', err);
    if (pw1 !== pw2) return toast.error('Die Passwörter stimmen nicht überein.');
    setPwBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw1 });
    setPwBusy(false);
    if (error) return toast.error('Passwort konnte nicht geändert werden', friendlyError(error));
    setPw1('');
    setPw2('');
    toast.success('Passwort geändert');
  }

  async function saveNotifications() {
    if (!prefs) return;
    setPrefsBusy(true);
    try {
      await savePrefs(prefs);
      toast.success('Benachrichtigungen gespeichert');
    } catch (e) {
      toast.error('Speichern fehlgeschlagen', friendlyError(e));
    } finally {
      setPrefsBusy(false);
    }
  }

  const eff = (v: boolean | null | undefined, d: boolean | undefined) => v ?? d ?? false;

  return (
    <div>
      <PageHeader eyebrow="Persönlich" title="Mein Konto" />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel-light p-6">
          <h2 className="card-title mb-4 flex items-center gap-2">
            <UserRound className="h-5 w-5 text-night-600" /> Profil
          </h2>
          <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
            <dt className="text-slate-500">Name</dt>
            <dd className="font-medium text-night-900">
              {profile?.first_name} {profile?.last_name}
            </dd>
            <dt className="text-slate-500">Benutzername</dt>
            <dd className="font-mono text-night-900">{profile?.username}</dd>
            <dt className="text-slate-500">Rolle</dt>
            <dd className="text-night-900">{isAdmin ? 'Administrator' : 'Benutzer'}</dd>
          </dl>
          <p className="mt-4 text-xs text-slate-500">Name und Rolle kann nur ein Administrator ändern.</p>

          <h3 className="mt-8 mb-3 flex items-center gap-2 font-semibold text-night-900">
            <KeyRound className="h-4 w-4 text-night-600" /> Passwort ändern
          </h3>
          <div className="space-y-3">
            <div className="relative">
              <input type={showPw ? 'text' : 'password'} className="field-input pr-10" placeholder="Neues Passwort" value={pw1} onChange={(e) => setPw1(e.target.value)} autoComplete="new-password" />
              <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400" onClick={() => setShowPw((s) => !s)} aria-label="Passwort anzeigen">
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <input type={showPw ? 'text' : 'password'} className="field-input" placeholder="Neues Passwort wiederholen" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
            <p className="field-hint">Mind. 10 Zeichen und drei von: Kleinbuchstaben, Großbuchstaben, Ziffern, Sonderzeichen.</p>
            <button className="btn-primary" onClick={changePassword} disabled={pwBusy || !pw1}>
              {pwBusy && <Spinner className="h-4 w-4" />} Passwort speichern
            </button>
          </div>
        </section>

        <section className="panel-light p-6">
          <h2 className="card-title mb-1 flex items-center gap-2">
            <Mail className="h-5 w-5 text-night-600" /> Meine Benachrichtigungen
          </h2>
          <p className="mb-4 text-sm text-slate-500">Voreinstellungen für E-Mails, die du bei deinen eigenen Aktionen versendest.</p>
          {!notifyAllowed ? (
            <Alert kind="info">E-Mail-Benachrichtigungen sind vom Administrator derzeit nicht für dich freigegeben.</Alert>
          ) : !prefs ? (
            <Spinner label="Wird geladen …" />
          ) : (
            <div>
              <div className="divide-y divide-slate-100">
                <Toggle checked={eff(prefs.notify_on_create, settings?.notify_on_create)} onChange={(v) => setPrefs({ ...prefs, notify_on_create: v })} label="Bei neuen Aufenthalten vorauswählen" />
                <Toggle checked={eff(prefs.notify_on_update, settings?.notify_on_update)} onChange={(v) => setPrefs({ ...prefs, notify_on_update: v })} label="Bei Änderungen vorauswählen" />
                <Toggle checked={eff(prefs.notify_on_delete, settings?.notify_on_delete)} onChange={(v) => setPrefs({ ...prefs, notify_on_delete: v })} label="Bei Löschungen vorauswählen" />
                <Toggle checked={eff(prefs.attach_ics, settings?.attach_ics_default)} onChange={(v) => setPrefs({ ...prefs, attach_ics: v })} label="Kalenderdatei (.ics) anhängen" />
              </div>
              {recipients.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-medium text-night-900">Zusätzlich immer vorausgewählt</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {recipients.map((r) => {
                      const checked = prefs.preselected_recipient_ids.includes(r.id) || r.is_default;
                      return (
                        <label key={r.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${r.is_default ? 'border-slate-200 bg-slate-50 text-slate-500' : 'cursor-pointer border-slate-200'}`}>
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-night-700"
                            checked={checked}
                            disabled={r.is_default}
                            onChange={(e) =>
                              setPrefs({
                                ...prefs,
                                preselected_recipient_ids: e.target.checked ? [...prefs.preselected_recipient_ids, r.id] : prefs.preselected_recipient_ids.filter((x) => x !== r.id),
                              })
                            }
                          />
                          {r.label}
                          {r.is_default && <span className="text-xs">(Standard)</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              <button className="btn-primary mt-5" onClick={saveNotifications} disabled={prefsBusy}>
                {prefsBusy && <Spinner className="h-4 w-4" />} Speichern
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
