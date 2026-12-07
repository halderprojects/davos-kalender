// Optionaler Browser-Test mit simuliertem Backend. Voraussetzung: "npm i -D playwright", Google Chrome,
// Build mit VITE_SUPABASE_URL=https://mock.supabase.co und "npx vite preview --port 4173". Screenshots landen in /tmp/shots.
// End-to-End-Test der Oberfläche mit gemocktem Supabase-Backend (REST/Auth/Functions).
import { chromium } from 'playwright';

const ADMIN = { id: '00000000-0000-0000-0000-00000000000a', username: 'sven', first_name: 'Sven', last_name: 'Halder', role: 'admin', active: true };
const settings = { id: 1, apartment_name: 'Ferienwohnung Davos', users_can_edit_all: false, users_can_notify: true, users_can_add_manual_emails: true, max_manual_emails: 5, notify_on_create: true, notify_on_update: true, notify_on_delete: true, attach_ics_default: true, email_enabled: true, email_from_name: 'Davos Kalender', email_reply_to: null, email_subject_prefix: null, app_url: null, daily_email_limit_per_user: 60, session_timeout_minutes: 120, updated_at: '2026-12-06T10:00:00Z' };
const mkB = (id, f, l, a, d, status = 'bestaetigt', color = '#1e4e8c') => ({ id, title: `Aufenthalt ${f} ${l}`, arrival: a, departure: d, guest_first_name: f, guest_last_name: l, guest_full_name: `${f} ${l}`, notes: null, status, color, sequence: 0, created_by: ADMIN.id, updated_by: ADMIN.id, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' });
const initialBookings = [
  mkB('b1', 'Sven', 'Müller', '2026-12-04', '2026-12-09'),
  mkB('b2', 'Anna', 'Zürcher', '2026-12-20', '2026-12-27', 'vorlaeufig', '#0e7490'),
  mkB('b3', 'Max', 'Mustermann', '2026-12-27', '2027-01-03', 'angefragt', '#b45309'),
  mkB('b4', 'Lea', 'Brunner', '2027-01-10', '2027-01-15', 'bestaetigt', '#9f1239'),
];
let bookings = [...initialBookings];
const recipients = [{ id: 'r1', label: 'Administrator', description: 'Verwaltung', is_default: true }, { id: 'r2', label: 'Haushälterin', description: 'Reinigung', is_default: true }, { id: 'r3', label: 'Weitere Person', description: 'Information', is_default: false }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ADMIN.id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
const user = { id: ADMIN.id, aud: 'authenticated', role: 'authenticated', email: 'sven@benutzer.davos.local', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' };
const calls = [];

async function mock(route) {
  const req = route.request();
  const url = new URL(req.url());
  const p = url.pathname;
  const wantsObject = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
  const body = req.postData() ? JSON.parse(req.postData()) : null;
  calls.push(`${req.method()} ${p}${url.search}`);
  const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(data) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (p === '/auth/v1/token') {
    if (body.password !== 'Richtig-Passwort1') return json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    return json({ access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user });
  }
  if (p === '/auth/v1/user') return json(user);
  if (p === '/auth/v1/logout') return route.fulfill({ status: 204 });
  if (p === '/rest/v1/profiles') return json(url.searchParams.get('id') ? (wantsObject ? ADMIN : [ADMIN]) : [ADMIN]);
  if (p === '/rest/v1/app_settings') return json(wantsObject ? settings : [settings]);
  if (p === '/rest/v1/bookings') return json(bookings);
  if (p === '/rest/v1/notification_preferences') return json(wantsObject ? null : []);
  if (p === '/rest/v1/rpc/list_selectable_recipients') return json(recipients);
  if (p === '/rest/v1/rpc/find_overlapping_bookings') {
    return json(bookings.filter((b) => b.status !== 'storniert' && b.arrival < body.p_departure && body.p_arrival < b.departure && b.id !== body.p_exclude));
  }
  if (p === '/rest/v1/rpc/create_booking') {
    const nb = mkB('n' + bookings.length, body.p_first_name, body.p_last_name, body.p_arrival, body.p_departure, body.p_status, body.p_color);
    nb.title = body.p_title;
    bookings = [...bookings, nb];
    return json({ booking: nb, history_id: 'h1' });
  }
  if (p === '/functions/v1/send-notification') return json({ sent: body.recipient_ids.length + body.manual_emails.length, failed: 0, results: [] });
  if (p === '/functions/v1/admin-users') return json({ users: [{ ...ADMIN, last_sign_in_at: '2026-12-06T09:00:00Z' }, { id: 'u2', username: 'erika', first_name: 'Erika', last_name: 'Muster', role: 'user', active: true, last_sign_in_at: null }] });
  if (p.startsWith('/rest/v1/email_recipients')) return json(recipients.map((r, i) => ({ ...r, email: ['sven@example.ch', 'haus@example.ch', 'info@example.ch'][i], active: true, sort_order: 100 })));
  if (p.startsWith('/rest/v1/booking_history')) return json([{ id: 'h1', booking_id: 'b4', action: 'geaendert', actor_id: ADMIN.id, actor_name: 'Sven Halder', old_data: { ...bookings[3], departure: '2027-01-14' }, new_data: bookings[3], changes: [{ field: 'departure', label: 'Abreisedatum', old: '2027-01-14', new: '2027-01-15' }], created_at: '2026-12-06T11:00:00Z' }, { id: 'h0', booking_id: 'b4', action: 'erstellt', actor_id: ADMIN.id, actor_name: 'Sven Halder', old_data: null, new_data: bookings[3], changes: [], created_at: '2026-12-06T10:00:00Z' }]);
  if (p.startsWith('/rest/v1/email_log')) return json([{ id: 'l1', booking_id: 'b4', history_id: 'h1', delivery_id: 'd1', recipient_email: 'haus@example.ch', subject: 'Aufenthalt in Davos geändert – Lea Brunner', event: 'geaendert', status: 'fehlgeschlagen', error_message: 'Resend 403: domain not verified', provider: 'resend', sent_at: '2026-12-06T11:00:05Z' }, { id: 'l2', booking_id: 'b4', history_id: 'h0', delivery_id: 'd0', recipient_email: 'sven@example.ch', subject: 'Neuer Aufenthalt in Davos – Lea Brunner', event: 'erstellt', status: 'gesendet', error_message: null, provider: 'resend', sent_at: '2026-12-06T10:00:05Z' }]);
  if (p.startsWith('/rest/v1/booking_email_recipients')) return json([{ id: 'd1', status: 'fehlgeschlagen', history_id: 'h1' }]);
  console.log('UNMOCKED', req.method(), p);
  return json({ message: 'unmocked' }, 404);
}

const results = [];
const check = (cond, msg) => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${msg}`); };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];

async function run(viewport, prefix) {
  bookings = [...initialBookings];
  calls.length = 0;
  const ctx = await browser.newContext({ viewport, locale: 'de-CH', timezoneId: 'Europe/Zurich' });
  await ctx.route('https://mock.supabase.co/**', mock);
  await ctx.clock?.setFixedTime?.(new Date('2026-12-06T15:00:00+01:00'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${prefix}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/WebSocket|realtime|websocket/i.test(m.text()) && errors.push(`${prefix} console: ${m.text()}`));
  await page.goto('http://localhost:4173/');
  await page.waitForSelector('#login-user');
  check(await page.locator('text=Übersicht').count() === 0, `${prefix}: Nicht angemeldet → nur Login sichtbar`);
  await page.screenshot({ path: `/tmp/shots/${prefix}-01-login.png` });
  // Falsches Passwort
  await page.fill('#login-user', 'sven');
  await page.fill('#login-pw', 'falsch');
  await page.click('button[type=submit]');
  await page.waitForSelector('text=Benutzername oder Passwort ist falsch.');
  check(true, `${prefix}: Fehlermeldung bei falschem Passwort`);
  // Passwort anzeigen
  await page.fill('#login-pw', 'Richtig-Passwort1');
  await page.click('button[aria-label="Passwort anzeigen"]');
  check((await page.getAttribute('#login-pw', 'type')) === 'text', `${prefix}: Passwort sichtbar machen`);
  await page.click('button[type=submit]');
  await page.waitForSelector('text=Willkommen im Belegungskalender');
  await page.waitForTimeout(600);
  check(await page.locator('h1:has-text("Sven")').count() > 0, `${prefix}: Dashboard mit Begrüßung`);
  check(await page.locator('text=Aktuell in der Wohnung').count() > 0, `${prefix}: Kachel "Aktuell in der Wohnung"`);
  await page.screenshot({ path: `/tmp/shots/${prefix}-02-dashboard.png`, fullPage: true });

  await page.goto('http://localhost:4173/#/kalender');
  await page.waitForSelector('.fc-daygrid-event');
  for (const v of ['Woche', 'Tag', 'Agenda', 'Monat']) {
    await page.click(`button[role=tab]:has-text("${v}")`);
    await page.waitForTimeout(300);
    if (v !== 'Monat') await page.screenshot({ path: `/tmp/shots/${prefix}-03-kalender-${v}.png` });
  }
  check(await page.locator('.fc-dayGridMonth-view').count() === 1, `${prefix}: Ansichten Monat/Woche/Tag/Agenda umschaltbar`);
  await page.screenshot({ path: `/tmp/shots/${prefix}-03-kalender-Monat.png`, fullPage: true });
  // Suche
  await page.fill('input[type=search]', 'zurcher');
  await page.waitForTimeout(200);
  check(await page.locator('text=1 passende Aufenthalte').count() === 1, `${prefix}: Suche findet "Zürcher" bei Eingabe "zurcher"`);
  await page.fill('input[type=search]', '');
  // Detail
  await page.click('.fc-daygrid-event:has-text("Anna Zürcher")');
  await page.waitForSelector('text=In Outlook übernehmen');
  await page.screenshot({ path: `/tmp/shots/${prefix}-04-detail.png` });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("In Outlook übernehmen")')]);
  const icsPath = await dl.path();
  const ics = (await import('node:fs')).readFileSync(icsPath, 'utf8');
  check(ics.includes('DTSTART;VALUE=DATE:20261220') && ics.includes('DTEND;VALUE=DATE:20261228'), `${prefix}: ICS-Download mit korrektem Zeitraum (${dl.suggestedFilename()})`);
  await page.keyboard.press('Escape');

  // Neuer Aufenthalt: Namensvalidierung
  await page.click(prefix === 'mobil' ? 'button[aria-label="Neuer Aufenthalt"]' : 'button:has-text("Neuer Aufenthalt") >> visible=true');
  await page.waitForSelector('#bf-first');
  await page.fill('#bf-first', 'Sven');
  await page.fill('#bf-arr', '2027-01-12');
  await page.fill('#bf-dep', '2027-01-18');
  await page.click('button:has-text("Aufenthalt speichern")');
  await page.waitForTimeout(300);
  check(await page.locator('text=Bitte gib den vollständigen Vor- und Nachnamen der Hauptperson an.').count() > 0, `${prefix}: Einzelner Vorname wird abgelehnt`);
  check(await page.locator('text=Achtung: Überschneidung').count() > 0, `${prefix}: Überschneidungswarnung erscheint`);
  await page.fill('#bf-last', 'Meier');
  await page.click('button:has-text("Aufenthalt speichern")');
  await page.waitForTimeout(300);
  check(await page.locator('text=Zeitraum bereits belegt').count() > 0 && !calls.some((c) => c.includes('create_booking')), `${prefix}: Speichern ohne Bestätigung der Überschneidung verhindert`);
  await page.fill('#bf-last', '  M  ');
  await page.click('#bf-first');
  check(await page.locator('text=mindestens zwei Buchstaben').count() > 0, `${prefix}: Nachname mit 1 Buchstaben abgelehnt`);
  await page.screenshot({ path: `/tmp/shots/${prefix}-05-formular-fehler.png` });
  // Gültig machen, Zeitraum frei wählen
  await page.fill('#bf-first', 'Claudia   Maria');
  await page.fill('#bf-last', 'von   Planta');
  await page.fill('#bf-arr', '2027-02-01');
  await page.fill('#bf-dep', '2027-02-08');
  await page.click('#bf-notes');
  check(await page.inputValue('#bf-first') === 'Claudia Maria', `${prefix}: Mehrfach-Leerzeichen bereinigt`);
  check(await page.locator('text=Achtung: Überschneidung').count() === 0, `${prefix}: Keine Warnung bei freiem Zeitraum`);
  check(await page.locator('text=2 Empfänger ausgewählt').count() === 1, `${prefix}: Standardempfänger (Administrator, Haushälterin) vorausgewählt`);
  await page.fill('input[placeholder="Weitere E-Mail-Adresse hinzufügen"]', 'kein-mail');
  await page.click('button:has-text("Hinzufügen")');
  check(await page.locator('text=Bitte eine gültige E-Mail-Adresse eingeben.').count() === 1, `${prefix}: Ungültige manuelle Adresse abgelehnt`);
  await page.fill('input[placeholder="Weitere E-Mail-Adresse hinzufügen"]', 'gast@example.ch');
  await page.click('button:has-text("Hinzufügen")');
  check(await page.locator('text=3 Empfänger ausgewählt').count() === 1, `${prefix}: Manuelle Adresse hinzugefügt`);
  await page.screenshot({ path: `/tmp/shots/${prefix}-06-formular-ok.png`, fullPage: true });
  await page.click('button:has-text("Aufenthalt speichern")');
  await page.waitForSelector('text=Aufenthalt erstellt');
  await page.waitForSelector('text=E-Mail versendet');
  check(calls.filter((c) => c.includes('rpc/create_booking')).length === 1, `${prefix}: create_booking aufgerufen`);
  check(calls.some((c) => c.includes('functions/v1/send-notification')), `${prefix}: E-Mail-Funktion aufgerufen`);
  await page.screenshot({ path: `/tmp/shots/${prefix}-07-gespeichert.png` });

  for (const [path, name] of [['#/aufenthalte', 'aufenthalte'], ['#/verwaltung/benutzer', 'admin-benutzer'], ['#/verwaltung/empfaenger', 'admin-empfaenger'], ['#/verwaltung/einstellungen', 'admin-einstellungen'], ['#/verwaltung/versandprotokoll', 'admin-protokoll'], ['#/verwaltung/verlauf', 'admin-verlauf'], ['#/konto', 'konto']]) {
    await page.goto(`http://localhost:4173/${path}`);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `/tmp/shots/${prefix}-08-${name}.png`, fullPage: true });
  }
  check(await page.locator('text=Meine Benachrichtigungen').count() === 1, `${prefix}: Konto-Seite`);
  await page.goto('http://localhost:4173/#/verwaltung/verlauf');
  await page.waitForTimeout(500);
  check(await page.locator('text=das Abreisedatum von 14.01. auf 15.01. geändert').count() === 1, `${prefix}: Verlauf in Klartext`);
  await page.goto('http://localhost:4173/#/verwaltung/versandprotokoll');
  await page.waitForTimeout(500);
  check(await page.locator('button:has-text("Erneut senden")').count() === 1, `${prefix}: Fehlgeschlagener Versand mit "Erneut senden"`);
  // Abmelden
  await page.click('button[aria-label="Abmelden"]');
  await page.waitForSelector('#login-user');
  check(true, `${prefix}: Abmelden führt zur Anmeldemaske`);
  await ctx.close();
}

await run({ width: 1440, height: 900 }, 'desktop');
await run({ width: 390, height: 844 }, 'mobil');
await browser.close();
console.log(results.join('\n'));
console.log('JS-Fehler:', errors.length ? errors.join('\n') : 'keine');
