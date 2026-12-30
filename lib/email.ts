import 'server-only';

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
/** Întoarce ID-ul mesajului acceptat de furnizor (dovada transmiterii) sau aruncă eroare. */
export async function sendEmail(m: { to: string; replyTo: string; subject: string; text: string; attachments?: { filename: string; content: Buffer }[]; idempotencyKey: string }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': m.idempotencyKey },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.to], cc: [m.replyTo], reply_to: m.replyTo, subject: m.subject, text: m.text,
      attachments: m.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString('base64') })) }),
  });
  const body = await res.json().catch(() => ({})) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? 'fără ID'}`);
  return body.id;
}
