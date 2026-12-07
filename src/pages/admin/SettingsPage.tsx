import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { friendlyError, sendTestMail, updateSettings } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { isValidEmail } from '../../lib/shared';
import type { AppSettings } from '../../lib/types';
import { Alert, LoadingBlock, Spinner, Toggle, useToast } from '../../components/ui';

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-4 border-b border-slate-100 px-5 py-6 last:border-0 md:grid-cols-[260px_1fr] sm:px-7">
      <div>
        <h3 className="font-semibold text-night-900">{title}</h3>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

export function SettingsPage() {
  const toast = useToast();
  const { settings, reloadSettings } = useAuth();
  const [form, setForm] = useState<AppSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  if (!form) return <div className="panel-light"><LoadingBlock /></div>;
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setForm({ ...form, [k]: v });
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);

  async function save() {
    if (!form) return;
    if (form.email_reply_to && !isValidEmail(form.email_reply_to)) return toast.error('Ungültige Antwortadresse');
    if (form.app_url && !/^https:\/\/\S+$/.test(form.app_url)) return toast.error('Die Website-Adresse muss mit https:// beginnen.');
    setSaving(true);
    try {
      await updateSettings({
        ...form,
        email_reply_to: form.email_reply_to?.trim() || null,
        email_subject_prefix: form.email_subject_prefix?.trim() || null,
        app_url: form.app_url?.trim() || null,
      });
      await reloadSettings();
      toast.success('Einstellungen gespeichert');
    } catch (e) {
      toast.error('Speichern fehlgeschlagen', friendlyError(e));
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    if (!isValidEmail(testEmail)) return toast.error('Bitte gültige E-Mail-Adresse eingeben.');
    setTesting(true);
    try {
      await sendTestMail(testEmail.trim());
      toast.success('Testmail versendet', `Bitte Posteingang von ${testEmail} prüfen.`);
    } catch (e) {
      toast.error('Testmail fehlgeschlagen', friendlyError(e));
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="panel-light overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-7">
        <div>
          <h2 className="card-title">Einstellungen</h2>
          <p className="text-sm text-slate-500">Berechtigungen, Benachrichtigungsregeln und E-Mail-Versand.</p>
        </div>
        <button className="btn-primary" onClick={save} disabled={!dirty || saving}>
          {saving && <Spinner className="h-4 w-4" />} Speichern
        </button>
      </div>

      <Section title="Allgemein">
        <div>
          <label className="field-label">Name der Wohnung</label>
          <input className="field-input" value={form.apartment_name} onChange={(e) => set('apartment_name', e.target.value)} maxLength={80} />
        </div>
        <div>
          <label className="field-label">Öffentliche Adresse der Website</label>
          <input className="field-input" value={form.app_url ?? ''} onChange={(e) => set('app_url', e.target.value)} placeholder="https://deinname.github.io/davos-kalender/" />
          <p className="field-hint">Wird in E-Mails als Button „Kalender öffnen“ verlinkt.</p>
        </div>
        <div>
          <label className="field-label">Automatische Abmeldung nach Inaktivität (Minuten)</label>
          <input type="number" min={5} max={10080} className="field-input w-40" value={form.session_timeout_minutes} onChange={(e) => set('session_timeout_minutes', Number(e.target.value))} />
          <p className="field-hint">Gilt, wenn „Angemeldet bleiben“ beim Login nicht gewählt wurde.</p>
        </div>
      </Section>

      <Section title="Berechtigungen" description="Administratoren dürfen immer alles bearbeiten.">
        <Toggle
          checked={form.users_can_edit_all}
          onChange={(v) => set('users_can_edit_all', v)}
          label="Normale Benutzer dürfen fremde Einträge bearbeiten und löschen"
          description="Aus: Jeder Benutzer kann nur seine eigenen Aufenthalte ändern."
        />
      </Section>

      <Section title="Benachrichtigungsregeln" description="Voreinstellungen im Bereich „E-Mail-Benachrichtigung“ des Formulars.">
        <Toggle checked={form.notify_on_create} onChange={(v) => set('notify_on_create', v)} label="Bei neuen Aufenthalten standardmäßig benachrichtigen" />
        <Toggle checked={form.notify_on_update} onChange={(v) => set('notify_on_update', v)} label="Bei Änderungen standardmäßig benachrichtigen" />
        <Toggle checked={form.notify_on_delete} onChange={(v) => set('notify_on_delete', v)} label="Bei Löschungen standardmäßig benachrichtigen" />
        <Toggle checked={form.attach_ics_default} onChange={(v) => set('attach_ics_default', v)} label="Kalenderdatei (.ics) standardmäßig anhängen" />
        <div className="my-2 h-px bg-slate-100" />
        <Toggle checked={form.users_can_notify} onChange={(v) => set('users_can_notify', v)} label="Normale Benutzer dürfen E-Mail-Benachrichtigungen senden" />
        <Toggle
          checked={form.users_can_add_manual_emails}
          onChange={(v) => set('users_can_add_manual_emails', v)}
          disabled={!form.users_can_notify}
          label="Normale Benutzer dürfen zusätzliche E-Mail-Adressen eingeben"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label">Max. zusätzliche Adressen pro Nachricht</label>
            <input type="number" min={0} max={20} className="field-input" value={form.max_manual_emails} onChange={(e) => set('max_manual_emails', Number(e.target.value))} />
          </div>
          <div>
            <label className="field-label">Tageslimit E-Mails pro Benutzer</label>
            <input type="number" min={1} max={500} className="field-input" value={form.daily_email_limit_per_user} onChange={(e) => set('daily_email_limit_per_user', Number(e.target.value))} />
          </div>
        </div>
      </Section>

      <Section title="E-Mail-Versand" description="Absenderadresse und API-Schlüssel werden sicher als Secrets in Supabase hinterlegt (siehe README).">
        <Toggle checked={form.email_enabled} onChange={(v) => set('email_enabled', v)} label="E-Mail-Versand aktiviert" description="Hauptschalter für alle Benachrichtigungen." />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label">Absendername</label>
            <input className="field-input" value={form.email_from_name} onChange={(e) => set('email_from_name', e.target.value)} maxLength={60} />
          </div>
          <div>
            <label className="field-label">Antwortadresse (optional)</label>
            <input type="email" className="field-input" value={form.email_reply_to ?? ''} onChange={(e) => set('email_reply_to', e.target.value)} placeholder="z. B. deine@adresse.ch" />
          </div>
        </div>
        <div>
          <label className="field-label">Betreff-Präfix (optional)</label>
          <input className="field-input sm:w-64" value={form.email_subject_prefix ?? ''} onChange={(e) => set('email_subject_prefix', e.target.value)} maxLength={30} placeholder="z. B. [Davos]" />
        </div>
        <div className="rounded-2xl bg-ice-50 p-4">
          <p className="mb-2 text-sm font-medium text-night-900">Versand testen</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input type="email" className="field-input" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="Empfänger der Testmail" />
            <button className="btn-outline shrink-0" onClick={test} disabled={testing || dirty}>
              {testing ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />} Testmail senden
            </button>
          </div>
          {dirty && <p className="field-hint">Bitte zuerst speichern.</p>}
        </div>
        {!form.email_enabled && <Alert kind="warning">Der E-Mail-Versand ist ausgeschaltet. Aufenthalte werden weiterhin gespeichert, aber niemand wird benachrichtigt.</Alert>}
      </Section>
    </section>
  );
}
