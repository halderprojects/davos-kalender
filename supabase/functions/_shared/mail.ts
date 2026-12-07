/**
 * Austauschbare E-Mail-Anbieter.
 * Standard: Resend. Ein späterer Wechsel (z. B. Postmark, Brevo, Mailgun) erfordert nur
 * eine neue Klasse, die MailProvider implementiert, und das Secret MAIL_PROVIDER.
 */

export interface MailAttachment {
  filename: string;
  content: string; // Klartext (wird für den Versand Base64-kodiert)
  contentType: string;
}

export interface MailMessage {
  from: string;
  to: string;
  replyTo?: string | null;
  subject: string;
  html: string;
  text: string;
  attachments?: MailAttachment[];
}

export interface MailResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export interface MailProvider {
  readonly name: string;
  send(msg: MailMessage): Promise<MailResult>;
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

class ResendProvider implements MailProvider {
  readonly name = 'resend';
  constructor(private apiKey: string) {}

  async send(msg: MailMessage): Promise<MailResult> {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: msg.from,
          to: [msg.to],
          reply_to: msg.replyTo || undefined,
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
          attachments: msg.attachments?.map((a) => ({
            filename: a.filename,
            content: toBase64(a.content),
            content_type: a.contentType,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
      if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${data.message ?? data.name ?? 'Unbekannter Fehler'}`.slice(0, 500) };
      return { ok: true, id: data.id };
    } catch (e) {
      return { ok: false, error: `Verbindung zu Resend fehlgeschlagen: ${(e as Error).message}`.slice(0, 500) };
    }
  }
}

export function getMailProvider(): MailProvider {
  const provider = (Deno.env.get('MAIL_PROVIDER') ?? 'resend').toLowerCase();
  switch (provider) {
    case 'resend': {
      const key = Deno.env.get('RESEND_API_KEY');
      if (!key) throw new Error('RESEND_API_KEY ist nicht gesetzt.');
      return new ResendProvider(key);
    }
    default:
      throw new Error(`Unbekannter MAIL_PROVIDER: ${provider}`);
  }
}

/** Absender "Name <adresse>" – Adresse kommt aus dem Secret MAIL_FROM (verifizierte Domain). */
export function senderAddress(fromName: string): string {
  const from = Deno.env.get('MAIL_FROM');
  if (!from) throw new Error('MAIL_FROM ist nicht gesetzt.');
  const cleanName = fromName.replace(/[<>"\r\n]/g, '').trim() || 'Davos Kalender';
  return `${cleanName} <${from}>`;
}
