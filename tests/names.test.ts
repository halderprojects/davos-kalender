import { describe, expect, it } from 'vitest';
import { isValidEmail, isValidUsername, NAME_ERROR_MESSAGE, normalizeName, validatePassword, validatePersonName } from '../supabase/functions/_shared/shared/names.ts';

describe('Namensprüfung der Hauptperson', () => {
  it('akzeptiert vollständige Namen', () => {
    const r = validatePersonName('Sven', 'Müller');
    expect(r.ok).toBe(true);
    expect(r.fullName).toBe('Sven Müller');
  });
  it('akzeptiert Doppelnamen, Bindestriche, Apostrophe und Umlaute', () => {
    expect(validatePersonName('Anna-Lena', "D'Angelo").ok).toBe(true);
    expect(validatePersonName('Jean Luc', 'von Arx').ok).toBe(true);
    expect(validatePersonName('Zoë', 'Ølsen').ok).toBe(true);
    expect(validatePersonName('Li', 'Wu').ok).toBe(true);
  });
  it('lehnt einen einzelnen Vornamen ab', () => {
    const r = validatePersonName('Sven', '');
    expect(r.ok).toBe(false);
    expect(r.errors.general).toBe(NAME_ERROR_MESSAGE);
  });
  it('lehnt leere Namen und reine Leerzeichen ab', () => {
    expect(validatePersonName('', '').ok).toBe(false);
    expect(validatePersonName('   ', '   ').ok).toBe(false);
    expect(validatePersonName('\t', '\n').errors.general).toBe(NAME_ERROR_MESSAGE);
  });
  it('verlangt je mindestens zwei Zeichen', () => {
    expect(validatePersonName('S', 'Müller').ok).toBe(false);
    expect(validatePersonName('Sven', 'M').ok).toBe(false);
    expect(validatePersonName('Sven', 'M.').ok).toBe(false);
    expect(validatePersonName('Sv', 'Mü').ok).toBe(true);
  });
  it('lehnt Ziffern und Sonderzeichen ab', () => {
    expect(validatePersonName('Sven2', 'Müller').ok).toBe(false);
    expect(validatePersonName('Sven', '<script>').ok).toBe(false);
    expect(validatePersonName('Sven', 'Mül@ler').ok).toBe(false);
  });
  it('bereinigt mehrfache Leerzeichen', () => {
    const r = validatePersonName('  Anna   Maria ', ' von    Berg  ');
    expect(r.ok).toBe(true);
    expect(r.firstName).toBe('Anna Maria');
    expect(r.lastName).toBe('von Berg');
    expect(normalizeName('  a \t b  ')).toBe('a b');
  });
  it('gibt einen Hinweis, wenn der ganze Name im Vornamenfeld steht', () => {
    expect(validatePersonName('Sven Müller', '').errors.general).toContain('Nachnamen');
  });
});

describe('Benutzername, E-Mail, Passwort', () => {
  it('prüft Benutzernamen', () => {
    expect(isValidUsername('sven')).toBe(true);
    expect(isValidUsername('Sven.Halder')).toBe(true); // wird kleingeschrieben
    expect(isValidUsername('sv')).toBe(false);
    expect(isValidUsername('sven halder')).toBe(false);
    expect(isValidUsername('sven@x')).toBe(false);
    expect(isValidUsername('.sven')).toBe(false);
  });
  it('prüft E-Mail-Adressen', () => {
    expect(isValidEmail('haus@beispiel.ch')).toBe(true);
    expect(isValidEmail('a.b+c@sub.domain.com')).toBe(true);
    expect(isValidEmail('kein-at.ch')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('a..b@x.ch')).toBe(false);
    expect(isValidEmail('a@x.ch\r\nBcc: evil@x.ch')).toBe(false);
  });
  it('prüft Passwortstärke', () => {
    expect(validatePassword('kurz')).not.toBeNull();
    expect(validatePassword('nurkleinbuchstaben')).not.toBeNull();
    expect(validatePassword('Davos-Jakobshorn26')).toBeNull();
  });
});
