import { createHmac, timingSafeEqual } from 'node:crypto';

/** Semnătura Svix folosită de Resend: HMAC-SHA256 peste „id.timestamp.corp”, cu toleranță de 5 minute. */
export function verifySvix(body: string, h: { id: string | null; timestamp: string | null; signature: string | null }, secret: string, now = Date.now()): boolean {
  if (!h.id || !h.timestamp || !h.signature || Math.abs(now / 1000 - Number(h.timestamp)) > 300) return false;
  const want = createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64')).update(`${h.id}.${h.timestamp}.${body}`).digest();
  return h.signature.split(' ').some((s) => { const got = Buffer.from(s.replace(/^v1,/, ''), 'base64'); return s.startsWith('v1,') && got.length === want.length && timingSafeEqual(got, want); });
}
