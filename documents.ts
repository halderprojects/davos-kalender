import { supabase } from './supabase';
import { friendlyError } from './api';

/** Privater Speicherbereich in Supabase Storage (siehe Migration 20261220000000_dokumente.sql). */
export const DOCUMENTS_BUCKET = 'dokumente';
export const MAX_DOCUMENT_MB = 25;

export interface AppDocument {
  /** Dateiname im Speicher, z. B. „Halder-Huus.pdf“ */
  name: string;
  /** Anzeigename ohne Endung, z. B. „Halder Huus“ */
  title: string;
  size: number | null;
  updatedAt: string | null;
}

/** „Halder-Huus_Infos.pdf“ → „Halder Huus Infos“ */
export function documentTitle(fileName: string): string {
  return fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || fileName;
}

/** Macht aus einem beliebigen Dateinamen einen sicheren Speichernamen (ohne Umlaute/Sonderzeichen). */
export function safeFileName(fileName: string): string {
  const base = fileName
    .replace(/\.pdf$/i, '')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 _-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80);
  return `${base || 'Dokument'}.pdf`;
}

export function formatFileSize(bytes: number | null): string {
  if (bytes == null) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export async function listDocuments(): Promise<AppDocument[]> {
  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).list('', { limit: 100, sortBy: { column: 'name', order: 'asc' } });
  if (error) throw new Error(friendlyError(error));
  return (data ?? [])
    .filter((f) => f.id && f.name.toLowerCase().endsWith('.pdf'))
    .map((f) => ({
      name: f.name,
      title: documentTitle(f.name),
      size: typeof f.metadata?.size === 'number' ? f.metadata.size : null,
      updatedAt: f.updated_at ?? f.created_at ?? null,
    }));
}

export async function uploadDocument(file: File, replace = false): Promise<string> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) throw new Error('Bitte eine PDF-Datei auswählen.');
  if (file.size > MAX_DOCUMENT_MB * 1024 * 1024) throw new Error(`Die Datei ist zu groß (höchstens ${MAX_DOCUMENT_MB} MB).`);
  const name = safeFileName(file.name);
  const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).upload(name, file, {
    upsert: replace,
    contentType: 'application/pdf',
    cacheControl: '60',
  });
  if (error) {
    if (/exists|duplicate/i.test(error.message)) throw new Error(`Es gibt bereits ein Dokument „${name}“. Bitte zuerst löschen oder „Ersetzen“ wählen.`);
    if (/bucket not found/i.test(error.message)) throw new Error('Der Speicher für Dokumente ist noch nicht eingerichtet. Bitte den Workflow „Supabase einrichten“ ausführen.');
    throw new Error(friendlyError(error));
  }
  return name;
}

export async function deleteDocument(name: string): Promise<void> {
  const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).remove([name]);
  if (error) throw new Error(friendlyError(error));
}

/** Lädt das PDF über einen kurzlebigen, signierten Link herunter (nur für angemeldete Benutzer). */
export async function downloadDocument(name: string): Promise<void> {
  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).createSignedUrl(name, 120, { download: name });
  if (error || !data?.signedUrl) throw new Error(error ? friendlyError(error) : 'Download-Link konnte nicht erstellt werden.');
  const a = document.createElement('a');
  a.href = data.signedUrl;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
