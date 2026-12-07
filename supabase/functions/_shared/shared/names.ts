/**
 * Namensprüfung für die Hauptperson eines Aufenthalts.
 * Diese Datei wird vom Frontend UND von den Edge Functions verwendet.
 * Die Datenbank prüft dieselben Regeln zusätzlich per Trigger (siehe SQL-Migration),
 * damit die Prüfung nicht durch Manipulation des Browsers umgangen werden kann.
 */

export const NAME_ERROR_MESSAGE = 'Bitte gib den vollständigen Vor- und Nachnamen der Hauptperson an.';

/** Zeichen, die in Namen nicht vorkommen dürfen (Ziffern und Sonderzeichen). */
const FORBIDDEN = /[0-9_@#$%&*+=<>{}[\]|\\/:;"!?~^§€£¥(),]/;

/** Mehrfache Leerzeichen/Tabs/Zeilenumbrüche zu einem Leerzeichen zusammenfassen und trimmen. */
export function normalizeName(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

/** Anzahl "echter" Buchstaben (ohne Leerzeichen, Bindestrich, Apostroph, Punkt). */
function letterCount(value: string): number {
  return value.replace(/[\s'’.\-]/g, '').length;
}

export interface NameValidationResult {
  ok: boolean;
  firstName: string;
  lastName: string;
  fullName: string;
  errors: { firstName?: string; lastName?: string; general?: string };
}

/**
 * Prüft Vor- und Nachname der Hauptperson.
 * Regeln: nicht leer, nicht nur Leerzeichen, je mindestens 2 Buchstaben,
 * keine Ziffern/Sonderzeichen, Mehrfach-Leerzeichen werden bereinigt.
 */
export function validatePersonName(first: string | null | undefined, last: string | null | undefined): NameValidationResult {
  const firstName = normalizeName(first);
  const lastName = normalizeName(last);
  const errors: NameValidationResult['errors'] = {};

  if (!firstName && !lastName) {
    errors.firstName = 'Vorname fehlt.';
    errors.lastName = 'Nachname fehlt.';
  } else {
    if (!firstName) errors.firstName = 'Vorname fehlt.';
    else if (FORBIDDEN.test(firstName)) errors.firstName = 'Der Vorname enthält unzulässige Zeichen (z. B. Ziffern).';
    else if (letterCount(firstName) < 2) errors.firstName = 'Der Vorname muss mindestens zwei Buchstaben enthalten.';

    if (!lastName) {
      errors.lastName = 'Nachname fehlt.';
      // Typischer Fehler: kompletter Name im Vornamenfeld
      if (firstName.includes(' ')) errors.general = 'Bitte trage den Nachnamen im Feld „Nachname“ ein.';
    } else if (FORBIDDEN.test(lastName)) errors.lastName = 'Der Nachname enthält unzulässige Zeichen (z. B. Ziffern).';
    else if (letterCount(lastName) < 2) errors.lastName = 'Der Nachname muss mindestens zwei Buchstaben enthalten.';
  }
  if ((errors.firstName || errors.lastName) && !errors.general) errors.general = NAME_ERROR_MESSAGE;

  const ok = !errors.firstName && !errors.lastName && !errors.general;
  return { ok, firstName, lastName, fullName: `${firstName} ${lastName}`.trim(), errors };
}

/** Benutzernamen: 3–32 Zeichen, Kleinbuchstaben, Ziffern, Punkt, Bindestrich, Unterstrich. */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,30}[a-z0-9]$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(value));
}

/** Einfache, robuste E-Mail-Prüfung. */
export const EMAIL_PATTERN =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

export function isValidEmail(value: string): boolean {
  const v = value.trim();
  return v.length <= 254 && EMAIL_PATTERN.test(v) && !v.includes('..') && !v.startsWith('.');
}

/** Passwortregeln für neue/zurückgesetzte Passwörter. */
export function validatePassword(pw: string): string | null {
  if (pw.length < 10) return 'Das Passwort muss mindestens 10 Zeichen lang sein.';
  if (pw.length > 72) return 'Das Passwort darf höchstens 72 Zeichen lang sein.';
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classes < 3) return 'Das Passwort braucht mindestens drei von: Kleinbuchstaben, Großbuchstaben, Ziffern, Sonderzeichen.';
  return null;
}
