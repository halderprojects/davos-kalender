# 🏔️ Davos-Wohnungskalender

Private, passwortgeschützte Kalender- und Buchungsplattform für die Ferienwohnung in Davos.
React + TypeScript + Vite + Tailwind + FullCalendar im Browser, Supabase (PostgreSQL, Auth,
Edge Functions) als Backend, Resend für E-Mails, Veröffentlichung über GitHub Pages.
Alles läuft mit **kostenlosen Tarifen**.

---

## Inhalt

1. [Funktionen](#1-funktionen)
2. [Was du brauchst](#2-was-du-brauchst)
3. [Schritt 1 – Code auf GitHub hochladen](#schritt-1--code-auf-github-hochladen)
4. [Schritt 2 – Supabase-Projekt anlegen](#schritt-2--supabase-projekt-anlegen)
5. [Schritt 3 – Datenbank und Edge Functions einrichten](#schritt-3--datenbank-und-edge-functions-einrichten)
6. [Schritt 4 – Resend (E-Mail) einrichten](#schritt-4--resend-e-mail-einrichten)
7. [Schritt 5 – Website auf GitHub Pages veröffentlichen](#schritt-5--website-auf-github-pages-veröffentlichen)
8. [Schritt 6 – Ersten Administrator anlegen](#schritt-6--ersten-administrator-anlegen)
9. [Schritt 7 – Erste Einstellungen in der App](#schritt-7--erste-einstellungen-in-der-app)
10. [Eigene Bilder hinterlegen](#eigene-bilder-hinterlegen)
11. [Bedienung im Alltag](#bedienung-im-alltag)
12. [Sicherheitskonzept](#sicherheitskonzept)
13. [Outlook, .ics und spätere Microsoft-365-Anbindung](#outlook-ics-und-spätere-microsoft-365-anbindung)
14. [E-Mail-Anbieter wechseln](#e-mail-anbieter-wechseln)
15. [Tests](#tests)
16. [Kosten und Grenzen der Gratis-Tarife](#kosten-und-grenzen-der-gratis-tarife)
17. [Fehlerbehebung](#fehlerbehebung)
18. [Projektstruktur](#projektstruktur)

---

## 1. Funktionen

- **Anmeldung** mit Benutzername + Passwort, Passwort sichtbar machen, „Angemeldet bleiben“,
  automatische Abmeldung bei Inaktivität, verständliche Fehlermeldungen. Ohne Anmeldung ist
  ausschließlich die Anmeldemaske sichtbar – und die Datenbank liefert ohne gültige Anmeldung nichts.
- **Rollen**: Administrator und Benutzer. Keine öffentliche Registrierung.
- **Kalender** (Monat, Woche, Tag, Agenda), Vor/Zurück, „Heute“, Datum direkt wählen,
  Klick auf freien Tag oder Markieren eines Zeitraums öffnet das Formular.
- **Aufenthalte** mit Titel, An-/Abreise, Hauptperson (Vor- und Nachname, Pflicht), Notizen, Status, Farbe.
- **Namensprüfung** im Browser **und** in der Datenbank (nicht umgehbar).
- **Überschneidungswarnung** – doppelte Belegung nur nach ausdrücklicher Bestätigung.
- **Live-Aktualisierung**: Änderungen erscheinen sofort bei allen angemeldeten Personen.
- **E-Mail-Benachrichtigungen** bei Erstellung, Änderung, Stornierung und Löschung, mit Empfänger-
  Checkboxen, Standardempfängern, manuellen Adressen und optionalem .ics-Anhang.
- **Versandprotokoll** mit Status und „Erneut senden“ für fehlgeschlagene E-Mails.
- **„In Outlook übernehmen“**: Outlook-kompatible .ics-Datei für jeden Aufenthalt.
- **Suche & Filter** (Name, Person, Status, Monat, Zeitraum), **Belegungsübersicht** mit freien Zeiträumen,
  Dashboard mit „Aktuell in der Wohnung“, nächsten Aufenthalten und nächstem freien Zeitraum.
- **Änderungsverlauf** in Klartext („Sven Müller hat das Abreisedatum von 15.01. auf 16.01. geändert.“).
- **Entwürfe gehen nicht verloren** (automatische Zwischenspeicherung, Warnung vor dem Verwerfen).

---

## 2. Was du brauchst

| Dienst | Wofür | Kosten |
|---|---|---|
| [GitHub](https://github.com) | Code + Website-Hosting (GitHub Pages) | gratis |
| [Supabase](https://supabase.com) | Datenbank, Anmeldung, serverseitige Funktionen | gratis (Free Plan) |
| [Resend](https://resend.com) | E-Mail-Versand | gratis (100 E-Mails/Tag) |
| Eigene Domain (z. B. `halder-davos.ch`) | **nötig, damit E-Mails an beliebige Empfänger gehen** | ca. CHF 10–20/Jahr |

> ⚠️ **Wichtig zur Domain:** Ohne eigene, bei Resend bestätigte Domain darf Resend nur an die
> E-Mail-Adresse deines eigenen Resend-Kontos senden (Testmodus). Für die Haushälterin und weitere
> Empfänger brauchst du eine Domain. Falls du schon eine besitzt (z. B. für eine private Website),
> kannst du diese verwenden. Kalender und alle anderen Funktionen laufen auch ohne Domain.

Hinweis zu GitHub Pages: Mit einem kostenlosen GitHub-Konto muss das Repository **öffentlich** sein,
damit Pages funktioniert. Das ist unbedenklich – im Code liegen **keine** Passwörter oder geheimen
Schlüssel; alle Daten liegen geschützt in Supabase.

---

## Schritt 1 – Code auf GitHub hochladen

**Empfohlen: GitHub Desktop** (überträgt auch den versteckten Ordner `.github` zuverlässig)

1. Auf github.com anmelden → oben rechts **+** → **New repository**.
   Name z. B. `davos-kalender`, **Public**, *keine* README anhaken → **Create repository**.
2. [GitHub Desktop](https://desktop.github.com) installieren und anmelden.
3. **File → Clone repository** → `davos-kalender` wählen → lokalen Ordner festlegen.
4. Den Inhalt des ZIP-Archivs (alle Dateien und Ordner, **inklusive** `.github`, `.gitignore`,
   `.env.example`) in diesen Ordner kopieren. Auf dem Mac versteckte Dateien im Finder mit
   `⌘ + ⇧ + .` einblenden.
5. In GitHub Desktop unten links eine Beschreibung eingeben (z. B. „Erste Version“) →
   **Commit to main** → **Push origin**.

**Alternative ohne Programm:** Auf der Repository-Seite **Add file → Upload files** und alle Ordner
hineinziehen. Prüfe danach, ob der Ordner `.github/workflows` mit drei Dateien vorhanden ist. Falls
nicht: **Add file → Create new file**, als Namen `.github/workflows/deploy-pages.yml` eintippen und den
Inhalt der gleichnamigen Datei aus dem ZIP einfügen (für alle drei Workflow-Dateien wiederholen).

---

## Schritt 2 – Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) registrieren → **New project**.
2. Name `davos-kalender`, ein **starkes Datenbank-Passwort** vergeben und **sicher notieren**,
   Region **Central EU (Zurich)** bzw. die nächstgelegene europäische Region → **Create**.
3. Notiere dir aus **Project Settings**:
   - **Project URL** (Data API) – z. B. `https://abcdefgh.supabase.co`
   - **Project Ref / ID** – der Teil `abcdefgh`
   - **API Keys → Publishable key** (`sb_publishable_…`) – falls nur „anon public“ angezeigt wird, diesen nehmen.
   - ⚠️ Den **Secret key / service_role key** brauchst du **nirgends** einzutragen. Niemals weitergeben.
4. **Öffentliche Registrierung abschalten:** Authentication → **Sign In / Providers** (bzw. *Settings*)
   → **„Allow new users to sign up“ ausschalten** → Speichern.
   (Zusätzlicher Schutz: Selbst ein so angelegtes Konto hätte kein Profil und sähe keinerlei Daten.)

---

## Schritt 3 – Datenbank und Edge Functions einrichten

### 3a) Zugangsdaten als GitHub-Secrets hinterlegen

1. Supabase → oben rechts Profilbild → **Account preferences → Access Tokens** →
   **Generate new token** (Name: `github`) → Token kopieren.
2. GitHub → dein Repository → **Settings → Secrets and variables → Actions → New repository secret**.
   Lege an:

| Name | Wert |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | der Token aus Punkt 1 |
| `SUPABASE_PROJECT_REF` | Project Ref, z. B. `abcdefgh` |
| `SUPABASE_DB_PASSWORD` | das Datenbank-Passwort aus Schritt 2 |
| `VITE_SUPABASE_URL` | Project URL, z. B. `https://abcdefgh.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Publishable key (`sb_publishable_…`) bzw. anon key |

### 3b) Einrichtung starten

GitHub → **Actions** → links **„Supabase einrichten (Datenbank + Edge Functions)“** → **Run workflow**
(beide Haken gesetzt lassen) → nach 1–2 Minuten sollte ein grüner Haken erscheinen.

Damit sind alle Tabellen, Sicherheitsregeln (RLS), Trigger und die beiden Edge Functions
`admin-users` und `send-notification` eingerichtet.

> **Alternative für die Datenbank:** Supabase → **SQL Editor** → Inhalt von
> `supabase/migrations/20261206000000_init.sql` einfügen → **Run**. Starte den Workflow danach nur mit
> dem Haken **„Edge Functions veröffentlichen“** (Migrationen-Haken entfernen), sonst meldet er,
> dass die Tabellen schon existieren.

---

## Schritt 4 – Resend (E-Mail) einrichten

1. Auf [resend.com](https://resend.com) registrieren.
2. **Domains → Add Domain** → deine Domain eingeben (am besten eine Subdomain wie
   `mail.deine-domain.ch`) → die angezeigten DNS-Einträge (TXT/MX) bei deinem Domain-Anbieter
   eintragen → warten, bis Resend „Verified“ anzeigt (meist Minuten, selten bis 24 h).
3. **API Keys → Create API Key** → Berechtigung *Sending access* → Schlüssel kopieren (`re_…`).
4. Supabase → **Edge Functions → Secrets** (bzw. *Project Settings → Edge Functions*) → folgende Secrets anlegen:

| Name | Wert | Pflicht |
|---|---|---|
| `RESEND_API_KEY` | `re_…` | ja |
| `MAIL_FROM` | Absenderadresse deiner bestätigten Domain, z. B. `kalender@mail.deine-domain.ch` | ja |
| `ALLOWED_ORIGINS` | Adresse deiner Website ohne Pfad, z. B. `https://deinname.github.io` | empfohlen |
| `MAIL_PROVIDER` | `resend` (Standard, nur für späteren Anbieterwechsel) | nein |
| `USERNAME_EMAIL_DOMAIN` | nur ändern, wenn du auch `VITE_USERNAME_EMAIL_DOMAIN` änderst | nein |

Der Resend-Schlüssel liegt damit **nur** serverseitig in Supabase – niemals im Browser oder auf GitHub.
Absendername, Antwortadresse und Betreff-Präfix stellst du später bequem in der App ein.

---

## Schritt 5 – Website auf GitHub Pages veröffentlichen

1. GitHub → Repository → **Settings → Pages** → bei **Source** „**GitHub Actions**“ wählen.
2. **Actions** → **„Website veröffentlichen (GitHub Pages)“** → **Run workflow**
   (läuft künftig automatisch bei jeder Änderung).
3. Nach dem grünen Haken findest du die Adresse unter Settings → Pages, z. B.
   **`https://deinname.github.io/davos-kalender/`**

---

## Schritt 6 – Ersten Administrator anlegen

Benutzer melden sich mit **Benutzername** an. Intern wird daraus eine technische Adresse
`benutzername@benutzer.davos.local` gebildet (an diese Adresse wird nie etwas gesendet).

1. Supabase → **Authentication → Users → Add user → Create new user**
   - E-Mail: `sven@benutzer.davos.local` (statt `sven` deinen gewünschten Benutzernamen, nur
     Kleinbuchstaben/Ziffern/Punkt/Bindestrich)
   - Passwort: ein **starkes** Passwort (mind. 10 Zeichen)
   - **Auto Confirm User** anhaken → **Create user**
2. Supabase → **SQL Editor** → folgendes ausführen (Benutzername, Vor- und Nachname anpassen):

```sql
select public.bootstrap_admin('sven', 'Sven', 'Halder');
```

3. Website öffnen → mit Benutzername `sven` und dem Passwort anmelden. Fertig!
   Alle weiteren Konten legst du ab jetzt **in der App** unter *Verwaltung → Benutzer* an.

---

## Schritt 7 – Erste Einstellungen in der App

1. **Verwaltung → Einstellungen**: „Öffentliche Adresse der Website“ eintragen (wird in E-Mails
   verlinkt), Absendername prüfen, **Testmail senden**.
2. **Verwaltung → E-Mail-Empfänger**: z. B.
   - *Administrator* – deine Adresse – Funktion „Verwaltung“ – ⭐ Standard
   - *Haushälterin* – ihre Adresse – Funktion „Reinigung“ – ⭐ Standard
   - *Weitere Person* – … – Funktion „Information“

   ⭐-Empfänger sind bei jeder neuen Buchung automatisch angehakt.
3. **Verwaltung → Benutzer**: Familienmitglieder anlegen (Passwort-Generator vorhanden), Rolle wählen.
4. **Einstellungen → Berechtigungen / Benachrichtigungsregeln** nach Wunsch anpassen
   (z. B. ob Benutzer fremde Einträge bearbeiten oder eigene E-Mail-Adressen eingeben dürfen).

---

## Eigene Bilder hinterlegen

Lege deine Fotos im Repository im Ordner **`public/images/`** ab – **genau mit diesen Dateinamen**.
Auf GitHub: Ordner `public/images` öffnen → **Add file → Upload files** → Commit. Nach ca. 1–2 Minuten
ist die Website automatisch aktualisiert. Fehlt ein Bild, zeigt die Seite eine gezeichnete
Alpen-Silhouette.

| Dateiname | Seite | Passendes Motiv |
|---|---|---|
| `login-hintergrund.jpg` | Anmeldemaske | **Jakobshorn** im Winter bei Morgen- oder Abendlicht, viel Himmel in der Bildmitte (dort liegt das Login-Fenster) |
| `dashboard-hintergrund.jpg` | Übersicht nach dem Login | **Davoser Bergpanorama** mit Davosersee bzw. Blick über Davos Platz/Dorf |
| `kalender-hintergrund.jpg` | Kalender & Aufenthalte | **Parsenn / Weissfluhjoch** – ruhige, weite Schneeflächen, wenig Details (das Bild liegt hinter dem Kalender) |
| `verwaltung-hintergrund.jpg` | Verwaltung & Mein Konto | Verschneiter Arvenwald, Sertig- oder Dischmatal, Dorf in der Dämmerung |

**Format:** JPG · Querformat 16:9 · **2560 × 1440 px** (mind. 1920 × 1080) · möglichst **unter 600 KB**
(z. B. mit [squoosh.app](https://squoosh.app), Qualität 70–80 %) · Dateinamen klein, ohne Umlaute.
Die Seite legt automatisch einen dunkelblauen Verlauf darüber, damit Texte gut lesbar bleiben –
eher helle, ruhige Fotos wirken am besten. Ein Bild tauschen = gleiche Datei mit gleichem Namen neu hochladen.

---

## Bedienung im Alltag

- **Neuer Aufenthalt:** Tag im Kalender anklicken, mehrere Tage markieren (Smartphone: kurz gedrückt halten)
  oder Button „Neuer Aufenthalt“. Hauptperson mit Vor- **und** Nachname eingeben.
- **An- und Abreise:** Der Abreisetag wird im Kalender mit angezeigt. Ein Wechseltag (Abreise A = Anreise B)
  gilt **nicht** als Überschneidung. Übernachtungen = Abreise − Anreise.
- **Stornieren statt löschen:** Status „Storniert“ setzen – der Eintrag bleibt sichtbar (durchgestrichen),
  blockiert aber den Zeitraum nicht mehr.
- **E-Mail fehlgeschlagen?** Der Aufenthalt bleibt **immer** gespeichert; eine deutliche Meldung weist darauf hin.
  Der Administrator kann im **Versandprotokoll** „Erneut senden“ klicken.

---

## Sicherheitskonzept

- **Anmeldung über Supabase Auth** (Passwörter werden serverseitig mit bcrypt gespeichert); im Browser
  liegen keine Passwörter. „Angemeldet bleiben“ speichert nur das Sitzungs-Token (sonst nur bis zum Schließen des Browsers).
- **Row Level Security** auf jeder Tabelle. Nur Konten mit aktivem Profil sehen Daten; deaktivierte
  Konten werden zusätzlich auf Auth-Ebene gesperrt. Anonyme Zugriffe haben keinerlei Rechte.
- **Rechte in der Datenbank:** Benutzer dürfen nur eigene Einträge ändern/löschen (außer der Admin erlaubt
  es anders); Ersteller-ID kann nicht gefälscht werden; Profile, Rollen, Protokolle sind nur serverseitig schreibbar.
- **Namensprüfung, Datumsprüfung und Änderungsverlauf** laufen als Datenbank-Trigger.
- **Letzter Administrator** kann nicht gelöscht/deaktiviert werden.
- **E-Mail-Missbrauchsschutz:** E-Mail-Inhalte werden ausschließlich serverseitig aus der Datenbank erzeugt;
  normale Benutzer können nur zu ihren eigenen, frischen Änderungen einmalig senden, sehen keine
  gespeicherten Adressen, haben ein Tageslimit und – falls erlaubt – nur wenige manuelle Adressen.
  HTML- und Header-Injection werden verhindert.
- **Datensparsamkeit:** Das Versandprotokoll speichert nur Empfängeradresse, Betreff, Status und Fehlertext –
  keine Inhalte oder Notizen – und wird nach 365 Tagen automatisch bereinigt.
- **Benutzerverwaltung** nur über die Edge Function `admin-users`, die die Admin-Rolle serverseitig prüft.

---

## Outlook, .ics und spätere Microsoft-365-Anbindung

- **„In Outlook übernehmen“** erzeugt eine RFC-5545-konforme Datei: ganztägig (`VALUE=DATE`),
  `DTEND` = Abreisetag + 1 (der Standard sieht ein exklusives Ende vor – so erscheint der Abreisetag
  in Outlook mit), eindeutige UID pro Aufenthalt, `SEQUENCE` für Aktualisierungen, Zeitzone Europe/Zurich,
  Zeilenfaltung und Escaping. Öffnet man nach einer Änderung die neue Datei, aktualisiert Outlook den
  bestehenden Termin (gleiche UID). Eine Beispieldatei liegt unter `docs/beispiel-aufenthalt.ics`.
- **Als E-Mail-Anhang**: Häkchen „Kalenderdatei (.ics) anhängen“ im Formular.
- **Microsoft Graph (später):** Die Architektur ist dafür vorbereitet. Jede Änderung erzeugt einen
  Eintrag in `booking_history` mit altem und neuem Stand, und die Termin-UID ist stabil. Eine zusätzliche
  Edge Function `outlook-sync` könnte diese Einträge lesen und per Graph-API (`/me/calendars/{id}/events`)
  Termine anlegen, ändern oder löschen; die Outlook-Event-ID würde in einer neuen Spalte
  `bookings.outlook_event_id` gespeichert. Der .ics-Export bleibt davon unabhängig bestehen.

---

## E-Mail-Anbieter wechseln

Der Versand ist in `supabase/functions/_shared/mail.ts` gekapselt. Für einen anderen Anbieter
(z. B. Postmark, Brevo, Mailgun) eine neue Klasse mit der Methode `send()` ergänzen, im `switch`
registrieren und das Secret `MAIL_PROVIDER` umstellen. Vorlagen, Protokoll und Oberfläche bleiben unverändert.

---

## Tests

| Bereich | Befehl / Ort |
|---|---|
| Unit-Tests (Namensprüfung, Datum, Überschneidung, ICS, E-Mail-Vorlagen, Verlauf, Filter) | `npm test` (läuft auch automatisch vor jedem Deployment) |
| Typprüfung & Build | `npm run build` |
| Datenbank: RLS, Rechte, Validierung, Verlauf | `supabase/tests/run-local.sh` gegen eine **leere Test-Datenbank** |
| Oberfläche im Browser (simuliertes Backend) | `tests/e2e/oberflaeche-mock.mjs` (Anleitung im Dateikopf) |

Für lokale Entwicklung: Node.js 22 installieren, `.env.example` nach `.env.local` kopieren, Werte eintragen,
`npm install` und `npm run dev`.

---

## Kosten und Grenzen der Gratis-Tarife

- **Supabase Free:** 500 MB Datenbank – reicht für Jahrzehnte an Aufenthalten. Gratis-Projekte werden nach
  ca. 7 Tagen ohne Aktivität pausiert; der mitgelieferte Workflow **„Supabase aktiv halten“** fragt deshalb
  alle 3 Tage die API an. (GitHub stoppt zeitgesteuerte Workflows, wenn 60 Tage lang nichts am Repository
  geändert wurde – dann unter Actions einfach wieder aktivieren.) Ein pausiertes Projekt lässt sich im
  Supabase-Dashboard mit einem Klick wieder starten; es gehen keine Daten verloren.
- **Resend Free:** 100 E-Mails pro Tag, 3000 pro Monat.
- **GitHub Pages:** gratis für öffentliche Repositories.

---

## Fehlerbehebung

| Problem | Lösung |
|---|---|
| Login-Seite meldet „Verbindung zur Datenbank ist noch nicht eingerichtet“ | Secrets `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` prüfen, Workflow „Website veröffentlichen“ erneut starten |
| „Benutzername oder Passwort ist falsch“ beim ersten Admin | Wurde der Auth-Benutzer mit `…@benutzer.davos.local` und „Auto Confirm“ angelegt? Wurde `bootstrap_admin` ausgeführt? |
| „Dieses Konto ist nicht freigeschaltet“ | Es fehlt das Profil → `bootstrap_admin` ausführen bzw. Benutzer in der App anlegen |
| E-Mail schlägt fehl mit „domain not verified“ / 403 | Domain in Resend bestätigen und `MAIL_FROM` mit dieser Domain verwenden |
| E-Mail: „E-Mail-Versand ist nicht eingerichtet“ | Secrets `RESEND_API_KEY` und `MAIL_FROM` in Supabase setzen |
| Benutzerverwaltung lädt nicht | Workflow „Supabase einrichten“ mit „Edge Functions veröffentlichen“ ausführen; ggf. `ALLOWED_ORIGINS` prüfen |
| Website zeigt 404 | Settings → Pages → Source muss „GitHub Actions“ sein |
| Supabase lehnt die Adresse `…@benutzer.davos.local` ab | Eine andere interne Domain wählen (z. B. `benutzer.deine-domain.ch`), in GitHub unter *Settings → Secrets and variables → Actions → Variables* die Variable `USERNAME_EMAIL_DOMAIN` sowie in Supabase das Secret `USERNAME_EMAIL_DOMAIN` setzen und `bootstrap_admin('sven','Sven','Halder','benutzer.deine-domain.ch')` verwenden |
| Änderungen anderer erscheinen nicht sofort | Seite neu laden; Live-Updates benötigen die Realtime-Freigabe aus der Migration (wird automatisch gesetzt) |

---

## Projektstruktur

```
├── .github/workflows/        GitHub Actions: Pages-Deployment, Supabase-Einrichtung, Keep-alive
├── public/
│   ├── images/               ← hier deine Hintergrundbilder ablegen
│   └── favicon.svg
├── src/
│   ├── components/           Layout, Kalender, Formulare, Dialoge, Empfängerauswahl, UI-Bausteine
│   ├── pages/                Login, Übersicht, Kalender, Aufenthalte, Konto
│   │   └── admin/            Benutzer, Empfänger, Einstellungen, Versandprotokoll, Verlauf
│   ├── lib/                  Supabase-Client, Anmeldung, API, Datenhaltung, Filter, Verlauf
│   └── styles/index.css      Alpines Design (Tailwind), FullCalendar-Stil
├── supabase/
│   ├── migrations/           Komplettes Datenbankschema inkl. RLS und Triggern
│   ├── functions/
│   │   ├── admin-users/      Benutzerverwaltung (nur Admin)
│   │   ├── send-notification/E-Mail-Versand, Wiederholung, Testmail
│   │   └── _shared/          Server-Helfer, Mail-Anbieter, gemeinsame Logik (auch vom Frontend genutzt)
│   └── tests/                Datenbanktests
├── tests/                    Unit-Tests (Vitest)
├── docs/beispiel-aufenthalt.ics
└── .env.example
```
