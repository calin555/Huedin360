import 'server-only';

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
/** Întoarce ID-ul mesajului acceptat de furnizor. Expeditorul este mereu domeniul platformei; cetățeanul apare în Reply-To, nu în From. */
export async function sendEmail(m: { to: string; cc?: string; replyTo: string[]; fromName: string; subject: string; text: string; attachments?: { filename: string; content: Buffer }[]; idempotencyKey: string }) {
  const address = /<([^>]+)>/.exec(process.env.EMAIL_FROM!)?.[1] ?? process.env.EMAIL_FROM!.trim();
  const res = await fetch(`${process.env.RESEND_BASE_URL || 'https://api.resend.com'}/emails`, {
    method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': m.idempotencyKey },
    body: JSON.stringify({ from: `"${m.fromName.replace(/["\r\n<>]/g, '')}" <${address}>`, to: [m.to], cc: m.cc ? [m.cc] : undefined, reply_to: m.replyTo.length ? m.replyTo : undefined, subject: m.subject.replace(/[\r\n]+/g, ' '), text: m.text,
      attachments: m.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString('base64') })) }),
  });
  const body = await res.json().catch(() => ({})) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? 'fără ID'}`);
  return body.id;
}
